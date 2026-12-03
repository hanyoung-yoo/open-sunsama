import Foundation

/// 서버 쪽 동작. 앱은 APIClient로, 테스트는 가짜로 채운다.
protocol PomodoroBackend: AnyObject {
    /// focus_session을 만들고 id를 돌려준다.
    func createSession(taskId: String, kind: Phase, targetMins: Int, startedAt: Date) async throws -> String
    func finishSession(id: String, status: SessionStatus, endedAt: Date) async throws
    /// 할 일 타이머를 켜거나 끈다(서버에서 둘 다 멱등).
    func setTaskTimer(taskId: String, running: Bool) async throws
}

protocol LedgerStore: AnyObject {
    func load() -> PomodoroLedger
    func save(_ ledger: PomodoroLedger)
}

/// 소유 상태를 JSON 파일로 남긴다. 앱을 다시 켜도 어떤 세션이 내 것인지 안다.
final class FileLedgerStore: LedgerStore {
    let url: URL

    init(url: URL) { self.url = url }

    func load() -> PomodoroLedger {
        guard let data = try? Data(contentsOf: url) else { return PomodoroLedger() }
        let d = JSONDecoder()
        d.dateDecodingStrategy = .millisecondsSince1970
        return (try? d.decode(PomodoroLedger.self, from: data)) ?? PomodoroLedger()
    }

    func save(_ ledger: PomodoroLedger) {
        let e = JSONEncoder()
        e.dateEncodingStrategy = .millisecondsSince1970
        guard let data = try? e.encode(ledger) else { return }
        try? FileManager.default.createDirectory(at: url.deletingLastPathComponent(), withIntermediateDirectories: true)
        try? data.write(to: url, options: .atomic)
    }
}

/// 프로세스 사이 배타 잠금(flock). 앱이 두 개 떠도 구간 전환은 한쪽만 한다.
final class FileLock {
    private let path: String
    private var fd: Int32 = -1

    init(url: URL) {
        try? FileManager.default.createDirectory(at: url.deletingLastPathComponent(), withIntermediateDirectories: true)
        path = url.path
    }

    deinit { if fd >= 0 { close(fd) } }

    func tryLock() -> Bool {
        if fd < 0 { fd = open(path, O_CREAT | O_RDWR, 0o600) }
        guard fd >= 0 else { return false }
        return flock(fd, LOCK_EX | LOCK_NB) == 0
    }

    func unlock() {
        if fd >= 0 { flock(fd, LOCK_UN) }
    }
}

enum PomodoroEvent: Equatable {
    /// 앞 구간이 끝나 다음 구간이 시작됐다
    case phaseStarted(Phase, finishedMins: Int, nextMins: Int)
    /// 자리를 비운 사이 사이클이 끝났다
    case endedWhileAway
}

/// 세션 목록과 그것을 받은 시각
struct SessionsSnapshot {
    let sessions: [ServerSession]
    let fetchedAt: Date
}

/// 소유한 사이클을 서버와 맞춰 굴린다. 모든 변경은 잠금 안에서, 디스크의 최신 장부를 다시 읽고 한다.
/// 순서 원칙: 다음 상태를 먼저 저장하고 그다음 서버를 부른다. 그래서 중간에 꺼져도
/// 끝난 구간을 두 번 마감하거나 새 구간을 두 번 만들지 않는다.
final class PomodoroCoordinator {
    private let backend: PomodoroBackend
    private let store: LedgerStore
    private let lock: FileLock
    private let settings: () -> PomodoroSettings
    private let gate = NSLock()
    private var busy = false

    var onEvent: ((PomodoroEvent) -> Void)?

    init(backend: PomodoroBackend, store: LedgerStore, lock: FileLock, settings: @escaping () -> PomodoroSettings) {
        self.backend = backend
        self.store = store
        self.lock = lock
        self.settings = settings
    }

    var cycle: OwnedCycle? { store.load().cycle }

    // MARK: 사용자 동작

    /// 이 할 일로 새 집중 구간을 시작한다. 이미 소유한 사이클이 있으면 취소하고 바꾼다.
    func start(taskId: String, now: Date = Date()) async {
        _ = await exclusive(wait: true) { ledger in
            if let current = ledger.cycle {
                let t = PomodoroEngine.transition(from: current, reason: .stopped, settings: self.settings(), now: now)
                if let close = t.close { ledger.pendingCloses.append(close) }
                if current.taskId != taskId { try? await self.backend.setTaskTimer(taskId: current.taskId, running: false) }
            }
            ledger.cycle = PomodoroEngine.startFocus(taskId: taskId, settings: self.settings(), now: now)
            self.store.save(ledger)
            await self.flushCloses(&ledger)
            try? await self.backend.setTaskTimer(taskId: taskId, running: true)
            await self.createIfNeeded(&ledger, now: now)
        }
    }

    func stop(now: Date = Date()) async {
        _ = await exclusive(wait: true) { ledger in
            guard let current = ledger.cycle else { return }
            let t = PomodoroEngine.transition(from: current, reason: .stopped, settings: self.settings(), now: now)
            await self.apply(t, from: current, to: &ledger, now: now)
        }
    }

    func skip(now: Date = Date()) async {
        _ = await exclusive(wait: true) { ledger in
            guard let current = ledger.cycle else { return }
            let t = PomodoroEngine.transition(from: current, reason: .skipped, settings: self.settings(), now: now)
            await self.apply(t, from: current, to: &ledger, now: now)
        }
    }

    // MARK: 주기 점검

    /// 매초(세션 없이)와 폴링 때(세션과 함께) 부른다. 다른 프로세스가 잠금을 쥐고 있으면 건너뛴다.
    /// - Returns: 건너뛰었으면 false
    @discardableResult
    func tick(now: Date = Date(), sessions: SessionsSnapshot? = nil) async -> Bool {
        let ran = await exclusive(wait: false) { ledger in
            if let snap = sessions {
                let reconciled = PomodoroEngine.reconcile(owned: ledger.cycle, sessions: snap.sessions)
                if reconciled != ledger.cycle {
                    ledger.cycle = reconciled
                    self.store.save(ledger)
                }
                if var c = ledger.cycle, c.needsCreate {
                    if let found = PomodoroEngine.adoptable(for: c, in: snap.sessions) {
                        c.sessionId = found.id
                        c.needsCreate = false
                        ledger.cycle = c
                        self.store.save(ledger)
                    } else if c.lastCreateAttempt.map({ snap.fetchedAt > $0 }) ?? true {
                        // 지난 시도 뒤에 받은 목록에도 없으니 정말 안 만들어졌다.
                        await self.createIfNeeded(&ledger, now: now)
                    }
                }
            }
            await self.flushCloses(&ledger)
            if let c = ledger.cycle, PomodoroEngine.isOver(c, now: now) {
                let t = PomodoroEngine.transition(from: c, reason: .completed, settings: self.settings(), now: now)
                await self.apply(t, from: c, to: &ledger, now: now)
            }
        }
        return ran != nil
    }

    // MARK: 내부

    private func apply(_ t: PomodoroEngine.Transition, from previous: OwnedCycle, to ledger: inout PomodoroLedger, now: Date) async {
        ledger.cycle = t.next
        if let close = t.close { ledger.pendingCloses.append(close) }
        store.save(ledger)
        await flushCloses(&ledger)
        try? await backend.setTaskTimer(taskId: previous.taskId, running: t.taskTimerRunning)
        await createIfNeeded(&ledger, now: now)
        if let phase = t.announce, let next = t.next {
            onEvent?(.phaseStarted(phase, finishedMins: previous.targetMins, nextMins: next.targetMins))
        } else if t.endedWhileAway {
            onEvent?(.endedWhileAway)
        }
    }

    private func createIfNeeded(_ ledger: inout PomodoroLedger, now: Date) async {
        guard var c = ledger.cycle, c.needsCreate else { return }
        c.lastCreateAttempt = now
        ledger.cycle = c
        store.save(ledger)
        do {
            let id = try await backend.createSession(taskId: c.taskId, kind: c.phase, targetMins: c.targetMins, startedAt: c.startedAt)
            c.sessionId = id
            c.needsCreate = false
            ledger.cycle = c
            store.save(ledger)
        } catch {
            // 다음 폴링에서 서버 목록을 확인한 뒤에만 다시 만든다.
        }
    }

    private func flushCloses(_ ledger: inout PomodoroLedger) async {
        for close in ledger.pendingCloses {
            do {
                try await backend.finishSession(id: close.sessionId, status: close.status, endedAt: close.endedAt)
            } catch let error as APIError where error.status == 404 {
                // 서버에 없는 세션은 더 마감할 것이 없다.
            } catch {
                continue
            }
            ledger.pendingCloses.removeAll { $0 == close }
            store.save(ledger)
        }
    }

    /// 같은 프로세스 안의 중첩 호출(gate)과 다른 프로세스(flock)를 모두 막고, 최신 장부로 body를 돈다.
    private func exclusive(wait: Bool, _ body: (inout PomodoroLedger) async -> Void) async -> PomodoroLedger? {
        let deadline = Date().addingTimeInterval(wait ? 5 : 0)
        while true {
            if acquire() { break }
            if Date() >= deadline { return nil }
            try? await Task.sleep(nanoseconds: 100_000_000)
        }
        defer { release() }
        var ledger = store.load()
        await body(&ledger)
        return ledger
    }

    private func acquire() -> Bool {
        gate.lock()
        defer { gate.unlock() }
        guard !busy else { return false }
        guard lock.tryLock() else { return false }
        busy = true
        return true
    }

    private func release() {
        gate.lock()
        defer { gate.unlock() }
        lock.unlock()
        busy = false
    }
}
