import XCTest

/// 서버 대역: 호출을 센다. 매 호출에서 한 번 양보해 동시 실행이 실제로 겹치게 한다.
final class FakeBackend: PomodoroBackend {
    private let q = NSLock()
    private(set) var creates: [(task: String, kind: Phase, start: Date)] = []
    private(set) var finishes: [(id: String, status: SessionStatus, end: Date)] = []
    private(set) var timers: [(task: String, running: Bool)] = []
    var failCreate = false
    private var nextId = 0

    func createSession(taskId: String, kind: Phase, targetMins: Int, startedAt: Date) async throws -> String {
        try? await Task.sleep(nanoseconds: 20_000_000)
        if failCreate { throw APIError(message: "offline", status: nil) }
        return q.withLock {
            nextId += 1
            creates.append((taskId, kind, startedAt))
            return "s\(nextId)"
        }
    }

    func finishSession(id: String, status: SessionStatus, endedAt: Date) async throws {
        try? await Task.sleep(nanoseconds: 20_000_000)
        q.withLock { finishes.append((id, status, endedAt)) }
    }

    func setTaskTimer(taskId: String, running: Bool) async throws {
        q.withLock { timers.append((taskId, running)) }
    }
}

final class PomodoroCoordinatorTests: XCTestCase {
    let t0 = Date(timeIntervalSince1970: 1_800_000_000)
    let settings = PomodoroSettings(focusMins: 25, breakMins: 5)
    var dir: URL!

    override func setUp() {
        dir = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
        try? FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
    }

    override func tearDown() {
        try? FileManager.default.removeItem(at: dir)
    }

    /// 같은 장부 파일·잠금 파일을 쓰는 "앱 인스턴스" 하나
    func instance(_ backend: FakeBackend) -> PomodoroCoordinator {
        PomodoroCoordinator(backend: backend,
                            store: FileLedgerStore(url: dir.appendingPathComponent("ledger.json")),
                            lock: FileLock(url: dir.appendingPathComponent("ledger.lock")),
                            settings: { [settings] in settings })
    }

    func seedOwnedFocus(startedAt: Date, sessionId: String = "s0") {
        var c = PomodoroEngine.startFocus(taskId: "t1", settings: settings, now: startedAt)
        c.sessionId = sessionId
        c.needsCreate = false
        FileLedgerStore(url: dir.appendingPathComponent("ledger.json")).save(PomodoroLedger(cycle: c))
    }

    func testStartRecordsSessionAndRunsTaskTimer() async {
        let b = FakeBackend()
        let app = instance(b)
        await app.start(taskId: "t1", now: t0)
        XCTAssertEqual(b.creates.count, 1)
        XCTAssertEqual(b.creates.first?.kind, .focus)
        XCTAssertEqual(b.timers.last?.running, true)
        XCTAssertEqual(app.cycle?.sessionId, "s1")
        XCTAssertEqual(app.cycle?.needsCreate, false)
    }

    func testPhaseEndClosesOnceEvenWhenTickedRepeatedly() async {
        let b = FakeBackend()
        seedOwnedFocus(startedAt: t0)
        let app = instance(b)
        let end = t0 + 1500
        for i in 0..<5 { await app.tick(now: end + Double(i)) }
        XCTAssertEqual(b.finishes.map(\.id), ["s0"])
        XCTAssertEqual(b.finishes.first?.status, .completed)
        XCTAssertEqual(b.creates.count, 1)
        XCTAssertEqual(b.creates.first?.kind, .break)
        XCTAssertEqual(b.timers.map(\.running), [false], "휴식으로 넘어가면 할 일 타이머를 멈춘다")
    }

    // 앱 재시작: 새 인스턴스가 같은 장부를 읽으면 이미 넘긴 구간을 다시 마감하지 않는다.
    func testRestartDoesNotRepeatTransition() async {
        let b = FakeBackend()
        seedOwnedFocus(startedAt: t0)
        await instance(b).tick(now: t0 + 1501)
        let restarted = instance(b)
        await restarted.tick(now: t0 + 1502)
        await restarted.tick(now: t0 + 1510)
        XCTAssertEqual(b.finishes.count, 1)
        XCTAssertEqual(b.creates.count, 1)
        XCTAssertEqual(restarted.cycle?.phase, .break)
        XCTAssertEqual(restarted.cycle?.sessionId, "s1")
    }

    // 재시작: POST가 서버에 닿았지만 응답 전에 꺼졌다 → 다시 켜면 서버 세션을 입양하고 새로 만들지 않는다.
    func testRestartAdoptsSessionCreatedBeforeCrash() async {
        let b = FakeBackend()
        let brk = PomodoroEngine.nextPhase(after: PomodoroEngine.startFocus(taskId: "t1", settings: settings, now: t0),
                                           settings: settings, startedAt: t0 + 1500)
        var pending = brk
        pending.lastCreateAttempt = t0 + 1500
        FileLedgerStore(url: dir.appendingPathComponent("ledger.json")).save(PomodoroLedger(cycle: pending))
        let onServer = ServerSession(id: "srv", taskId: "t1", kind: .break, startedAt: t0 + 1500,
                                     targetMins: 5, status: .running, endedAt: nil)
        let app = instance(b)
        await app.tick(now: t0 + 1560, sessions: SessionsSnapshot(sessions: [onServer], fetchedAt: t0 + 1560))
        XCTAssertEqual(b.creates.count, 0)
        XCTAssertEqual(app.cycle?.sessionId, "srv")
        XCTAssertEqual(app.cycle?.needsCreate, false)
    }

    // 생성 실패: 그 시도 이전에 받은 목록으로는 재시도하지 않고, 이후 목록에 없을 때만 한 번 다시 만든다.
    func testFailedCreateRetriesOnlyWithFresherSessionList() async {
        let b = FakeBackend()
        b.failCreate = true
        let app = instance(b)
        await app.start(taskId: "t1", now: t0)
        XCTAssertNil(app.cycle?.sessionId)
        b.failCreate = false
        await app.tick(now: t0 + 5, sessions: SessionsSnapshot(sessions: [], fetchedAt: t0 - 1))
        XCTAssertEqual(b.creates.count, 0, "시도 전의 목록은 근거가 안 된다")
        await app.tick(now: t0 + 15, sessions: SessionsSnapshot(sessions: [], fetchedAt: t0 + 14))
        XCTAssertEqual(b.creates.count, 1)
        await app.tick(now: t0 + 30, sessions: SessionsSnapshot(sessions: [], fetchedAt: t0 + 29))
        XCTAssertEqual(b.creates.count, 1)
    }

    // 중복 실행: 두 인스턴스가 같은 순간에 점검해도 마감·생성은 한 번뿐이다.
    func testDuplicateInstancesAdvanceOnlyOnce() async {
        let b = FakeBackend()
        seedOwnedFocus(startedAt: t0)
        let a = instance(b), c = instance(b)
        let now = t0 + 1501
        async let r1 = a.tick(now: now)
        async let r2 = c.tick(now: now)
        async let r3 = a.tick(now: now)
        _ = await (r1, r2, r3)
        await c.tick(now: now + 1)
        await a.tick(now: now + 2)
        XCTAssertEqual(b.finishes.count, 1)
        XCTAssertEqual(b.creates.count, 1)
    }

    // 수면 복귀: 집중이 끝난 지 2분 뒤 깨어남 → 집중 한 번 마감, 휴식을 원래 끝난 시각부터.
    func testWakeShortlyAfterPhaseEnd() async {
        let b = FakeBackend()
        seedOwnedFocus(startedAt: t0)
        let app = instance(b)
        await app.tick(now: t0 + 27 * 60)
        await app.tick(now: t0 + 27 * 60 + 1)
        XCTAssertEqual(b.finishes.count, 1)
        XCTAssertEqual(b.finishes.first?.end, t0 + 1500)
        XCTAssertEqual(b.creates.map(\.start), [t0 + 1500])
        XCTAssertEqual(app.cycle?.phase, .break)
    }

    // 수면 복귀: 몇 시간 뒤 깨어남 → 집중 한 번만 마감, 구간을 몰아 만들지 않고 사이클 종료.
    func testWakeAfterLongSleepEndsCycleOnce() async {
        let b = FakeBackend()
        seedOwnedFocus(startedAt: t0)
        let app = instance(b)
        var events: [PomodoroEvent] = []
        app.onEvent = { events.append($0) }
        await app.tick(now: t0 + 4 * 3600)
        await app.tick(now: t0 + 4 * 3600 + 1)
        XCTAssertEqual(b.finishes.count, 1)
        XCTAssertEqual(b.creates.count, 0)
        XCTAssertNil(app.cycle)
        XCTAssertEqual(b.timers.map(\.running), [false])
        XCTAssertEqual(events, [.endedWhileAway])
    }

    // 외부(웹) 세션은 읽기 전용: 끝난 시각이 지나도 이 앱은 아무것도 보내지 않는다.
    func testExternalSessionIsNeverTouched() async {
        let b = FakeBackend()
        let app = instance(b)
        let web = ServerSession(id: "web", taskId: "t1", kind: .focus, startedAt: t0,
                                targetMins: 25, status: .running, endedAt: nil)
        await app.tick(now: t0 + 3600, sessions: SessionsSnapshot(sessions: [web], fetchedAt: t0 + 3600))
        XCTAssertTrue(b.finishes.isEmpty)
        XCTAssertTrue(b.creates.isEmpty)
        XCTAssertTrue(b.timers.isEmpty)
        XCTAssertEqual(PomodoroEngine.display(owned: app.cycle, sessions: [web]), .external(web))
    }

    // 다른 곳에서 우리 세션을 끝냈으면 소유를 내려놓고, 지난 구간을 현재로 보이지 않는다.
    func testOwnedSessionCancelledElsewhereIsDropped() async {
        let b = FakeBackend()
        seedOwnedFocus(startedAt: t0, sessionId: "mine")
        let app = instance(b)
        let gone = ServerSession(id: "mine", taskId: "t1", kind: .focus, startedAt: t0,
                                 targetMins: 25, status: .cancelled, endedAt: t0 + 60)
        await app.tick(now: t0 + 120, sessions: SessionsSnapshot(sessions: [gone], fetchedAt: t0 + 120))
        XCTAssertNil(app.cycle)
        XCTAssertEqual(PomodoroEngine.display(owned: app.cycle, sessions: [gone]), .none)
        XCTAssertTrue(b.finishes.isEmpty)
    }

    func testStopCancelsAndStopsTimer() async {
        let b = FakeBackend()
        let app = instance(b)
        await app.start(taskId: "t1", now: t0)
        await app.stop(now: t0 + 60)
        XCTAssertNil(app.cycle)
        XCTAssertEqual(b.finishes.map(\.status), [.cancelled])
        XCTAssertEqual(b.timers.last?.running, false)
    }

    func testSkipFromFocusGoesToBreak() async {
        let b = FakeBackend()
        let app = instance(b)
        await app.start(taskId: "t1", now: t0)
        await app.skip(now: t0 + 60)
        XCTAssertEqual(app.cycle?.phase, .break)
        XCTAssertEqual(b.finishes.map(\.status), [.cancelled])
        XCTAssertEqual(b.creates.count, 2)
    }
}
