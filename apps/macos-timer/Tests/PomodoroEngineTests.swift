import XCTest

final class PomodoroEngineTests: XCTestCase {
    let t0 = Date(timeIntervalSince1970: 1_800_000_000)
    let settings = PomodoroSettings(focusMins: 25, breakMins: 5)

    func session(_ id: String, _ kind: Phase = .focus, start: Date, mins: Int = 25,
                 status: SessionStatus = .running, ended: Date? = nil, task: String? = "t1") -> ServerSession {
        ServerSession(id: id, taskId: task, kind: kind, startedAt: start, targetMins: mins, status: status, endedAt: ended)
    }

    func testSecondsLeftRoundsUpLikeWeb() {
        let c = PomodoroEngine.startFocus(taskId: "t1", settings: settings, now: t0)
        XCTAssertEqual(PomodoroEngine.secondsLeft(until: c.endsAt, now: t0), 1500)
        XCTAssertEqual(PomodoroEngine.secondsLeft(until: c.endsAt, now: t0 + 0.4), 1500)
        XCTAssertEqual(PomodoroEngine.secondsLeft(until: c.endsAt, now: t0 + 1500), 0)
        XCTAssertFalse(PomodoroEngine.isOver(c, now: t0 + 1499.5))
        XCTAssertTrue(PomodoroEngine.isOver(c, now: t0 + 1500))
    }

    func testNextPhaseAlternatesAndCountsCycles() {
        let focus = PomodoroEngine.startFocus(taskId: "t1", settings: settings, now: t0)
        let brk = PomodoroEngine.nextPhase(after: focus, settings: settings, startedAt: t0 + 1500)
        XCTAssertEqual(brk.phase, .break)
        XCTAssertEqual(brk.targetMins, 5)
        XCTAssertEqual(brk.cycles, 1)
        XCTAssertTrue(brk.needsCreate)
        XCTAssertNil(brk.sessionId)
        let focus2 = PomodoroEngine.nextPhase(after: brk, settings: settings, startedAt: t0 + 1800)
        XCTAssertEqual(focus2.phase, .focus)
        XCTAssertEqual(focus2.cycles, 1)
    }

    // 회귀: 진행 중 세션이 없으면 지난(완료·취소) 구간을 현재로 보여 주지 않는다.
    func testDisplayIgnoresFinishedSessions() {
        let sessions = [
            session("a", start: t0 - 3600, status: .completed, ended: t0 - 2100),
            session("b", .break, start: t0 - 2100, mins: 5, status: .cancelled, ended: t0 - 2000),
        ]
        XCTAssertEqual(PomodoroEngine.display(owned: nil, sessions: sessions), .none)
    }

    // 회귀: status는 running인데 endedAt이 찍힌 이상한 줄도 현재가 아니다.
    func testDisplayIgnoresRunningRowWithEndedAt() {
        let sessions = [session("a", start: t0 - 60, status: .running, ended: t0 - 10)]
        XCTAssertEqual(PomodoroEngine.display(owned: nil, sessions: sessions), .none)
    }

    func testDisplayShowsExternalRunningSessionReadOnly() {
        let old = session("old", start: t0 - 7200, status: .completed, ended: t0 - 5700)
        let live = session("live", .break, start: t0 - 60, mins: 5)
        XCTAssertEqual(PomodoroEngine.display(owned: nil, sessions: [old, live]), .external(live))
    }

    func testOwnedCycleWinsOverExternal() {
        var c = PomodoroEngine.startFocus(taskId: "t1", settings: settings, now: t0)
        c.sessionId = "mine"
        let other = session("web", start: t0 - 10)
        XCTAssertEqual(PomodoroEngine.display(owned: c, sessions: [other]), .owned(c))
    }

    func testReconcileDropsCycleFinishedElsewhere() {
        var c = PomodoroEngine.startFocus(taskId: "t1", settings: settings, now: t0)
        c.sessionId = "mine"
        c.needsCreate = false
        let cancelled = session("mine", start: t0, status: .cancelled, ended: t0 + 30)
        XCTAssertNil(PomodoroEngine.reconcile(owned: c, sessions: [cancelled]))
        XCTAssertEqual(PomodoroEngine.display(owned: PomodoroEngine.reconcile(owned: c, sessions: [cancelled]),
                                              sessions: [cancelled]), .none)
        // 목록에 없으면(조회 범위 밖) 그대로 둔다.
        XCTAssertEqual(PomodoroEngine.reconcile(owned: c, sessions: []), c)
    }

    func testCompletedOnTimeStartsNextPhaseNow() {
        var c = PomodoroEngine.startFocus(taskId: "t1", settings: settings, now: t0)
        c.sessionId = "s1"
        let now = t0 + 1500 + 1
        let t = PomodoroEngine.transition(from: c, reason: .completed, settings: settings, now: now)
        XCTAssertEqual(t.close, PendingClose(sessionId: "s1", status: .completed, endedAt: t0 + 1500))
        XCTAssertEqual(t.next?.phase, .break)
        XCTAssertEqual(t.next?.startedAt, now)
        XCTAssertFalse(t.taskTimerRunning, "휴식 중에는 할 일 타이머를 멈춘다")
        XCTAssertEqual(t.announce, .break)
    }

    func testBreakEndResumesTaskTimer() {
        var c = PomodoroEngine.nextPhase(after: PomodoroEngine.startFocus(taskId: "t1", settings: settings, now: t0),
                                         settings: settings, startedAt: t0 + 1500)
        c.sessionId = "b1"
        let t = PomodoroEngine.transition(from: c, reason: .completed, settings: settings, now: t0 + 1800)
        XCTAssertEqual(t.next?.phase, .focus)
        XCTAssertTrue(t.taskTimerRunning)
    }

    func testLateWakeBackdatesNextPhaseWhenStillRunning() {
        var c = PomodoroEngine.startFocus(taskId: "t1", settings: settings, now: t0)
        c.sessionId = "s1"
        let now = t0 + 27 * 60 // 집중 끝(25분) 2분 뒤에 깨어남
        let t = PomodoroEngine.transition(from: c, reason: .completed, settings: settings, now: now)
        XCTAssertEqual(t.close?.endedAt, t0 + 1500)
        XCTAssertEqual(t.next?.phase, .break)
        XCTAssertEqual(t.next?.startedAt, t0 + 1500)
        XCTAssertFalse(t.endedWhileAway)
    }

    func testLongAbsenceEndsCycleInsteadOfChainingPhases() {
        var c = PomodoroEngine.startFocus(taskId: "t1", settings: settings, now: t0)
        c.sessionId = "s1"
        let t = PomodoroEngine.transition(from: c, reason: .completed, settings: settings, now: t0 + 3 * 3600)
        XCTAssertEqual(t.close, PendingClose(sessionId: "s1", status: .completed, endedAt: t0 + 1500))
        XCTAssertNil(t.next)
        XCTAssertFalse(t.taskTimerRunning)
        XCTAssertTrue(t.endedWhileAway)
        XCTAssertNil(t.announce)
    }

    func testSkipCancelsAndStopCancels() {
        var c = PomodoroEngine.startFocus(taskId: "t1", settings: settings, now: t0)
        c.sessionId = "s1"
        let skip = PomodoroEngine.transition(from: c, reason: .skipped, settings: settings, now: t0 + 60)
        XCTAssertEqual(skip.close?.status, .cancelled)
        XCTAssertEqual(skip.next?.phase, .break)
        XCTAssertNil(skip.announce)
        let stop = PomodoroEngine.transition(from: c, reason: .stopped, settings: settings, now: t0 + 60)
        XCTAssertEqual(stop.close?.status, .cancelled)
        XCTAssertNil(stop.next)
        XCTAssertFalse(stop.taskTimerRunning)
    }

    func testUncreatedPhaseHasNothingToClose() {
        let c = PomodoroEngine.startFocus(taskId: "t1", settings: settings, now: t0)
        XCTAssertNil(PomodoroEngine.transition(from: c, reason: .stopped, settings: settings, now: t0).close)
    }

    func testAdoptableMatchesOurStartedAt() {
        let c = PomodoroEngine.startFocus(taskId: "t1", settings: settings, now: t0)
        XCTAssertEqual(PomodoroEngine.adoptable(for: c, in: [session("x", start: t0 + 0.2)])?.id, "x")
        XCTAssertNil(PomodoroEngine.adoptable(for: c, in: [session("x", start: t0 + 30)]))
        XCTAssertNil(PomodoroEngine.adoptable(for: c, in: [session("x", start: t0, task: "other")]))
    }
}
