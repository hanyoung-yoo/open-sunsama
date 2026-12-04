import AppKit
import Combine
import Foundation
import WidgetKit

/// 앱 상태. 원본은 서버이고, 12초마다(그리고 버튼 직후) 다시 받는다.
/// 숫자는 받아 둔 시각으로 로컬에서 1초마다 계산한다.
@MainActor
final class AppModel: ObservableObject {
    @Published private(set) var activeTask: TaskItem?
    @Published private(set) var todayTasks: [TaskItem] = []
    @Published private(set) var sessions: [ServerSession] = []
    @Published private(set) var cycle: OwnedCycle?
    @Published private(set) var settings = PomodoroSettings()
    @Published private(set) var hasKey = KeychainStore.load() != nil
    @Published private(set) var lastError: String?
    @Published private(set) var lastSync: Date?
    /// App Group(위젯과 공유) 접근 점검 결과
    @Published private(set) var appGroupStatus = "확인 중"
    @Published var mode: TimerMode = AppConfig.mode {
        didSet { AppConfig.mode = mode; publishWidget() }
    }
    @Published var selectedTaskId: String? = AppConfig.selectedTaskId {
        didSet { AppConfig.selectedTaskId = selectedTaskId }
    }

    /// 오늘 목록에 없는 할 일(외부 세션의 할 일 등) 제목
    private var extraTitles: [String: String] = [:]
    private var cachedKey: String? = KeychainStore.load()
    private lazy var coordinator: PomodoroCoordinator = {
        let dir = AppConfig.supportDirectory
        let c = PomodoroCoordinator(
            backend: APIBackend { [weak self] in self?.client },
            store: FileLedgerStore(url: dir.appendingPathComponent("pomodoro-ledger.json")),
            lock: FileLock(url: dir.appendingPathComponent("pomodoro.lock")),
            settings: { [weak self] in self?.settings ?? PomodoroSettings() }
        )
        c.onEvent = { [weak self] event in Task { @MainActor in self?.announce(event) } }
        return c
    }()
    private var pollTimer: Timer?
    private var tickTimer: Timer?
    private var refreshCount = 0
    private var refreshing = false
    private var refreshAgain = false
    private var lastWidgetSnapshot: WidgetSnapshot?

    var client: APIClient? {
        guard let url = AppConfig.serverURL, let key = cachedKey else { return nil }
        return APIClient(baseURL: url, apiKey: key)
    }

    var isConfigured: Bool { client != nil }

    // MARK: 시작

    func startup() {
        cycle = coordinator.cycle
        // macOS가 App Group 접근을 묻는 동안 화면이 멈추지 않게 백그라운드에서 점검한다.
        DispatchQueue.global(qos: .utility).async { [weak self] in
            let status = AppGroup.probe()
            UserDefaults.standard.set(status, forKey: "appGroupProbe")
            Task { @MainActor in self?.appGroupStatus = status }
        }
        DispatchQueue.main.asyncAfter(deadline: .now() + 5) { [weak self] in
            guard let self, self.appGroupStatus == "확인 중" else { return }
            // ad-hoc 서명 + group. ID는 macOS가 사용자 승인을 기다리며 파일 접근을 막는다.
            self.appGroupStatus = "승인 대기: '다른 앱의 데이터 접근' 허용이 필요하거나, 개인 팀 서명이 필요해요"
        }
        pollTimer = Timer.scheduledTimer(withTimeInterval: 12, repeats: true) { [weak self] _ in
            Task { @MainActor in await self?.refresh() }
        }
        tickTimer = Timer.scheduledTimer(withTimeInterval: 1, repeats: true) { [weak self] _ in
            Task { @MainActor in await self?.tick() }
        }
        NSWorkspace.shared.notificationCenter.addObserver(
            forName: NSWorkspace.didWakeNotification, object: nil, queue: .main
        ) { [weak self] _ in
            Task { @MainActor in await self?.refresh() }
        }
        observeWidgetCommands()
        Task { await refresh() }
    }

    // MARK: 표시

    var pomodoroDisplay: PomodoroDisplay { PomodoroEngine.display(owned: cycle, sessions: sessions) }

    var isExternalPomodoro: Bool {
        if case .external = pomodoroDisplay { return true }
        return false
    }

    var isOwnedPomodoro: Bool { cycle != nil }

    /// 플로팅·위젯에 보여 줄 할 일: 뽀모도로 → 돌고 있는 타이머 → 고른 할 일
    var currentTaskId: String? {
        pomodoroDisplay.taskId ?? activeTask?.id ?? selectedTaskId ?? incompleteToday.first?.id
    }

    var currentTitle: String? {
        guard let id = currentTaskId else { return nil }
        return title(for: id)
    }

    func title(for id: String) -> String {
        if activeTask?.id == id, let t = activeTask?.title { return t }
        return todayTasks.first { $0.id == id }?.title ?? extraTitles[id] ?? "할 일"
    }

    var incompleteToday: [TaskItem] { todayTasks.filter { !$0.isCompleted } }

    var isTimerRunning: Bool { activeTask?.isRunning == true }

    /// 큰 숫자: 뽀모도로면 남은 시간, 아니면 경과 시간
    func bigNumber(at now: Date) -> String {
        if let end = pomodoroDisplay.endsAt {
            return TimerMath.format(PomodoroEngine.secondsLeft(until: end, now: now))
        }
        if let id = currentTaskId, let task = activeTask?.id == id ? activeTask : todayTasks.first(where: { $0.id == id }) {
            return TimerMath.format(task.loggedSeconds(at: now))
        }
        return TimerMath.format(0)
    }

    var statusLabel: String {
        switch pomodoroDisplay {
        case .owned(let c): return c.phase.label
        case .external(let s): return "\(s.kind.label) · 웹에서 진행 중"
        case .none: return isTimerRunning ? "기록 중" : (mode == .pomodoro ? "뽀모도로" : "일반 타이머")
        }
    }

    // MARK: 동작

    func playPause() async {
        if mode == .pomodoro || isOwnedPomodoro {
            guard !isOwnedPomodoro else { return }
            guard let id = currentTaskId else { return report("시작할 할 일을 골라 주세요") }
            await start(taskId: id)
        } else if let active = activeTask, active.isRunning {
            await run { try await $0.stopTimer(taskId: active.id) }
        } else if let id = currentTaskId {
            await start(taskId: id)
        } else {
            report("시작할 할 일을 골라 주세요")
        }
    }

    /// 지금 모드로 이 할 일을 시작한다.
    func start(taskId: String) async {
        selectedTaskId = taskId
        guard client != nil else { return report("설정에서 서버 주소와 API 키를 입력해 주세요") }
        if mode == .pomodoro {
            if isExternalPomodoro {
                return report("다른 곳(웹)에서 뽀모도로가 진행 중이에요. 거기서 끝낸 뒤 시작해 주세요")
            }
            Notifier.requestAuthorization()
            await coordinator.start(taskId: taskId)
            cycle = coordinator.cycle
            await refresh()
        } else {
            await run { try await $0.startTimer(taskId: taskId) }
        }
    }

    func skip() async {
        guard isOwnedPomodoro else { return }
        await coordinator.skip()
        cycle = coordinator.cycle
        await refresh()
    }

    /// 소유한 뽀모도로를 끝내고 할 일 타이머도 멈춘다. 웹에서 시작한 뽀모도로는 건드리지 않는다.
    func stop() async {
        if isOwnedPomodoro {
            await coordinator.stop()
            cycle = coordinator.cycle
        }
        if let active = activeTask, active.isRunning, !isExternalPomodoro {
            await run { try await $0.stopTimer(taskId: active.id) }
        } else {
            await refresh()
        }
    }

    func setMode(_ newMode: TimerMode) {
        guard !isOwnedPomodoro else { return report("뽀모도로를 정지한 뒤 바꿀 수 있어요") }
        mode = newMode
    }

    private func run(_ body: (APIClient) async throws -> Void) async {
        guard let client else { return report("설정에서 서버 주소와 API 키를 입력해 주세요") }
        do {
            try await body(client)
            lastError = nil
        } catch {
            report(error.localizedDescription)
        }
        await refresh()
    }

    private func report(_ message: String) {
        lastError = message
    }

    // MARK: 설정

    func saveCredentials(serverURL: String, apiKey: String) -> String? {
        AppConfig.serverURLString = serverURL
        guard AppConfig.serverURL != nil else { return "서버 주소가 올바르지 않아요 (https://… 형식)" }
        let trimmed = apiKey.trimmingCharacters(in: .whitespacesAndNewlines)
        if !trimmed.isEmpty {
            do { try KeychainStore.save(trimmed) } catch { return error.localizedDescription }
            cachedKey = trimmed
        }
        hasKey = cachedKey != nil
        Task { await refresh() }
        return nil
    }

    func deleteKey() {
        KeychainStore.delete()
        cachedKey = nil
        hasKey = false
        activeTask = nil
        todayTasks = []
        sessions = []
        publishWidget()
    }

    func testConnection() async -> String {
        guard let client else { return "서버 주소와 API 키를 먼저 저장해 주세요" }
        do {
            let me = try await client.profile()
            _ = try await client.activeTimer()
            return "연결됨: \(me?.name ?? "사용자") · 뽀모도로 \(me?.pomodoroSettings.focusMins ?? 25)/\(me?.pomodoroSettings.breakMins ?? 5)분"
        } catch {
            return error.localizedDescription
        }
    }

    // MARK: 동기화

    func refresh() async {
        guard client != nil else { return publishWidget() }
        // 받는 중에 버튼이 눌렸으면 끝난 뒤 한 번 더 받아 버튼 결과를 바로 보여 준다.
        guard !refreshing else { refreshAgain = true; return }
        refreshing = true
        defer { refreshing = false }
        repeat {
            refreshAgain = false
            await refreshOnce()
        } while refreshAgain
    }

    private func refreshOnce() async {
        guard let client else { return }
        WidgetSnapshot.touchHeartbeat()
        let now = Date()
        do {
            async let active = client.activeTimer()
            async let today = client.tasks(on: JSONCoding.localDay(now))
            async let rows = client.focusSessions(from: now.addingTimeInterval(-12 * 3600), to: now.addingTimeInterval(60))
            let (a, t, r) = try await (active, today, rows)
            if refreshCount % 10 == 0, let me = try? await client.profile() {
                settings = me.pomodoroSettings
            }
            refreshCount += 1
            activeTask = a
            todayTasks = t.sorted { ($0.position ?? 0) < ($1.position ?? 0) }
            sessions = r.compactMap(\.session)
            await coordinator.tick(now: Date(), sessions: SessionsSnapshot(sessions: sessions, fetchedAt: now))
            cycle = coordinator.cycle
            await loadMissingTitles(client)
            lastSync = Date()
            if lastError?.hasPrefix("서버에 연결") == true || lastError?.hasPrefix("API 키") == true { lastError = nil }
        } catch {
            report(error.localizedDescription)
        }
        publishWidget()
    }

    private func loadMissingTitles(_ client: APIClient) async {
        guard let id = pomodoroDisplay.taskId ?? selectedTaskId,
              todayTasks.first(where: { $0.id == id }) == nil, activeTask?.id != id, extraTitles[id] == nil,
              let task = try? await client.task(id: id) else { return }
        extraTitles[id] = task.title
    }

    /// 매초: 소유한 구간이 끝났는지만 로컬로 본다(서버 호출은 끝났을 때만).
    private func tick() async {
        guard let c = cycle, PomodoroEngine.isOver(c, now: Date()) else { return }
        await coordinator.tick(now: Date())
        cycle = coordinator.cycle
        await refresh()
    }

    private func announce(_ event: PomodoroEvent) {
        switch event {
        case let .phaseStarted(phase, finished, next):
            if phase == .break {
                Notifier.post(title: "휴식 시간이에요", body: "\(finished)분을 마쳤어요. \(next)분 쉬세요.")
            } else {
                Notifier.post(title: "다시 집중할 시간이에요", body: "휴식이 끝났어요. 다음 집중을 시작해요.")
            }
        case .endedWhileAway:
            Notifier.post(title: "뽀모도로가 끝났어요", body: "자리를 비운 사이 구간이 끝나 사이클을 마쳤어요.")
        }
    }

    // MARK: 위젯

    func publishWidget() {
        var s = WidgetSnapshot()
        s.configured = isConfigured
        s.today = incompleteToday.prefix(3).map { .init(id: $0.id, title: $0.title) }
        if let id = currentTaskId { s.task = .init(id: id, title: title(for: id)) }
        let now = Date()
        switch pomodoroDisplay {
        case .owned(let c):
            s.mode = .pomodoro
            s.isRunning = true
            s.phase = c.phase.rawValue
            s.phaseStart = c.startedAt
            s.phaseEnd = c.endsAt
        case .external(let e):
            s.mode = .externalPomodoro
            s.isRunning = true
            s.phase = e.kind.rawValue
            s.phaseStart = e.startedAt
            s.phaseEnd = e.endsAt
        case .none:
            s.mode = isTimerRunning ? .timer : .idle
            s.isRunning = isTimerRunning
            if let id = currentTaskId,
               let task = activeTask?.id == id ? activeTask : todayTasks.first(where: { $0.id == id }) {
                let secs = task.loggedSeconds(at: now)
                s.elapsedSeconds = secs
                if task.isRunning { s.timerReference = now.addingTimeInterval(TimeInterval(-secs)) }
            }
        }
        var compare = s
        compare.updatedAt = .distantPast
        compare.timerReference = s.timerReference.map { Date(timeIntervalSince1970: ($0.timeIntervalSince1970 / 5).rounded() * 5) }
        compare.elapsedSeconds = s.isRunning ? 0 : s.elapsedSeconds
        guard compare != lastWidgetSnapshot else { return }
        lastWidgetSnapshot = compare
        s.updatedAt = now
        s.save()
        WidgetCenter.shared.reloadAllTimelines()
    }

    // MARK: 위젯 명령(위젯은 키 없이 명령만 남기고, 실행은 이 프로세스가 한다)

    private func observeWidgetCommands() {
        let center = CFNotificationCenterGetDarwinNotifyCenter()
        CFNotificationCenterAddObserver(center, Unmanaged.passUnretained(self).toOpaque(), { _, observer, _, _, _ in
            guard let observer else { return }
            let model = Unmanaged<AppModel>.fromOpaque(observer).takeUnretainedValue()
            Task { @MainActor in await model.processWidgetCommands() }
        }, AppGroup.commandNotification as CFString, nil, .deliverImmediately)
        // 알림을 놓쳐도 2초 안에 처리한다.
        Timer.scheduledTimer(withTimeInterval: 2, repeats: true) { [weak self] _ in
            Task { @MainActor in await self?.processWidgetCommands() }
        }
    }

    func processWidgetCommands() async {
        guard let defaults = AppGroup.defaults else { return }
        let commands = CommandQueue.drain(from: defaults)
        guard !commands.isEmpty else { return }
        for command in commands {
            switch command.action {
            case .start:
                if let id = command.taskId { await start(taskId: id) }
            case .stop:
                await stop()
            }
        }
        lastWidgetSnapshot = nil
        publishWidget()
    }
}
