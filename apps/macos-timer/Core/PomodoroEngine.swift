import Foundation

/// 뽀모도로 판정과 구간 전환. UI·네트워크와 무관한 순수 함수만 둔다.
/// 규칙은 웹 `apps/web/src/lib/pomodoro.ts`, `usePomodoro.ts`와 맞춘다:
/// 집중 → 휴식 → 집중 …, 집중 구간에만 할 일 타이머가 돌고, 구간마다 focus_session을 하나 남긴다.

enum Phase: String, Codable, Equatable {
    case focus
    case `break`

    var label: String { self == .focus ? "집중" : "휴식" }
}

enum SessionStatus: String, Codable, Equatable {
    case running, completed, cancelled
}

struct PomodoroSettings: Codable, Equatable {
    var focusMins = 25
    var breakMins = 5

    func minutes(for phase: Phase) -> Int { phase == .focus ? focusMins : breakMins }
}

/// 서버 focus_sessions 한 줄.
struct ServerSession: Equatable {
    let id: String
    let taskId: String?
    let kind: Phase
    let startedAt: Date
    let targetMins: Int
    let status: SessionStatus
    let endedAt: Date?

    /// 진행 중인 구간만 "현재"다. 끝났거나 취소된 구간은 절대 현재로 보지 않는다.
    var isRunning: Bool { status == .running && endedAt == nil }
    var endsAt: Date { startedAt.addingTimeInterval(TimeInterval(targetMins * 60)) }
}

/// 이 앱 인스턴스가 시작해 소유한 사이클. 소유권은 세션 id로 기록한다.
struct OwnedCycle: Codable, Equatable {
    var taskId: String
    var phase: Phase
    var startedAt: Date
    var targetMins: Int
    var cycles: Int
    /// 이 구간의 focus_session id. 생성이 확인되기 전에는 nil.
    var sessionId: String?
    /// 이 구간을 서버에 아직 만들지 못했다(POST 전이거나 응답을 못 받음).
    var needsCreate: Bool
    /// 마지막 POST 시도 시각. 이보다 나중에 받은 세션 목록으로만 재시도 여부를 정한다.
    var lastCreateAttempt: Date? = nil

    var endsAt: Date { startedAt.addingTimeInterval(TimeInterval(targetMins * 60)) }
}

/// 서버에 마감해야 할 구간. 성공할 때까지 장부에 남는다(PATCH는 같은 값으로 다시 보내도 안전하다).
struct PendingClose: Codable, Equatable {
    let sessionId: String
    let status: SessionStatus
    let endedAt: Date
}

/// 디스크에 남기는 소유 상태 전체.
struct PomodoroLedger: Codable, Equatable {
    var cycle: OwnedCycle?
    var pendingCloses: [PendingClose] = []
}

enum PomodoroDisplay: Equatable {
    case none
    /// 이 앱이 소유한 구간: 전환·정지 가능
    case owned(OwnedCycle)
    /// 웹 등 다른 곳에서 시작한 구간: 읽기 전용
    case external(ServerSession)

    var phase: Phase? {
        switch self {
        case .none: return nil
        case .owned(let c): return c.phase
        case .external(let s): return s.kind
        }
    }

    var endsAt: Date? {
        switch self {
        case .none: return nil
        case .owned(let c): return c.endsAt
        case .external(let s): return s.endsAt
        }
    }

    var startedAt: Date? {
        switch self {
        case .none: return nil
        case .owned(let c): return c.startedAt
        case .external(let s): return s.startedAt
        }
    }

    var taskId: String? {
        switch self {
        case .none: return nil
        case .owned(let c): return c.taskId
        case .external(let s): return s.taskId
        }
    }
}

enum PomodoroEngine {
    /// 구간 끝을 이만큼 넘겨서 알아챘으면(수면·앱 종료) "자리를 비웠다"고 본다.
    static let grace: TimeInterval = 90

    static func secondsLeft(until end: Date, now: Date) -> Int {
        max(0, Int(end.timeIntervalSince(now).rounded(.up)))
    }

    static func isOver(_ cycle: OwnedCycle, now: Date) -> Bool {
        secondsLeft(until: cycle.endsAt, now: now) == 0
    }

    static func startFocus(taskId: String, settings: PomodoroSettings, now: Date) -> OwnedCycle {
        OwnedCycle(taskId: taskId, phase: .focus, startedAt: now, targetMins: settings.focusMins,
                   cycles: 0, sessionId: nil, needsCreate: true)
    }

    /// 다음 구간: 집중 → 휴식(사이클 +1), 휴식 → 집중.
    static func nextPhase(after cycle: OwnedCycle, settings: PomodoroSettings, startedAt: Date) -> OwnedCycle {
        let next: Phase = cycle.phase == .focus ? .break : .focus
        return OwnedCycle(taskId: cycle.taskId, phase: next, startedAt: startedAt,
                          targetMins: settings.minutes(for: next),
                          cycles: cycle.cycles + (cycle.phase == .focus ? 1 : 0),
                          sessionId: nil, needsCreate: true)
    }

    /// 무엇을 보여 줄지. 소유한 구간이 먼저이고, 없으면 서버의 진행 중(running) 구간을 읽기 전용으로.
    /// 진행 중인 세션이 없으면 지난(완료·취소) 구간은 보여 주지 않는다.
    static func display(owned: OwnedCycle?, sessions: [ServerSession]) -> PomodoroDisplay {
        if let owned { return .owned(owned) }
        let running = sessions.filter(\.isRunning).max { $0.startedAt < $1.startedAt }
        return running.map(PomodoroDisplay.external) ?? .none
    }

    /// 서버가 우리 세션을 이미 끝냈으면(다른 곳에서 정지) 소유를 내려놓는다.
    /// 조회 범위 밖이라 안 보이는 경우는 그대로 둔다.
    static func reconcile(owned: OwnedCycle?, sessions: [ServerSession]) -> OwnedCycle? {
        guard let owned, let id = owned.sessionId,
              let server = sessions.first(where: { $0.id == id }) else { return owned }
        return server.isRunning ? owned : nil
    }

    /// POST는 성공했는데 응답 전에 꺼진 경우, 서버에 이미 생긴 세션을 찾아 다시 만들지 않는다.
    /// startedAt을 우리가 정해 보내므로 그것으로 맞춘다.
    static func adoptable(for cycle: OwnedCycle, in sessions: [ServerSession]) -> ServerSession? {
        sessions.first {
            $0.isRunning && $0.kind == cycle.phase && $0.taskId == cycle.taskId
                && $0.targetMins == cycle.targetMins
                && abs($0.startedAt.timeIntervalSince(cycle.startedAt)) < 1
        }
    }

    enum EndReason: Equatable { case completed, skipped, stopped }

    struct Transition: Equatable {
        /// PATCH할 구간(세션이 서버에 있을 때만)
        var close: PendingClose?
        var next: OwnedCycle?
        /// 전환 뒤 할 일 타이머가 돌아야 하는가(집중 구간에만)
        var taskTimerRunning: Bool
        /// 새로 시작한 구간 알림(완료로 넘어갈 때만)
        var announce: Phase?
        /// 자리를 비운 사이 다음 구간까지 끝나 사이클을 마쳤다
        var endedWhileAway = false
    }

    static func transition(from cycle: OwnedCycle, reason: EndReason, settings: PomodoroSettings, now: Date) -> Transition {
        func close(_ status: SessionStatus, at date: Date) -> PendingClose? {
            cycle.sessionId.map { PendingClose(sessionId: $0, status: status, endedAt: date) }
        }
        switch reason {
        case .stopped:
            return Transition(close: close(.cancelled, at: now), next: nil, taskTimerRunning: false, announce: nil)
        case .skipped:
            let next = nextPhase(after: cycle, settings: settings, startedAt: now)
            return Transition(close: close(.cancelled, at: now), next: next,
                              taskTimerRunning: next.phase == .focus, announce: nil)
        case .completed:
            let end = min(cycle.endsAt, now)
            if now.timeIntervalSince(cycle.endsAt) <= grace {
                // 제때 알아챘다: 웹과 같이 다음 구간을 지금 시작한다.
                let next = nextPhase(after: cycle, settings: settings, startedAt: now)
                return Transition(close: close(.completed, at: end), next: next,
                                  taskTimerRunning: next.phase == .focus, announce: next.phase)
            }
            // 수면·앱 종료로 늦게 알아챘다: 다음 구간을 원래 끝난 시각부터 센다.
            // 그것마저 이미 끝났으면 구간을 여러 개 몰아 만들지 않고 사이클을 마친다.
            let next = nextPhase(after: cycle, settings: settings, startedAt: cycle.endsAt)
            if now < next.endsAt {
                return Transition(close: close(.completed, at: cycle.endsAt), next: next,
                                  taskTimerRunning: next.phase == .focus, announce: next.phase)
            }
            return Transition(close: close(.completed, at: cycle.endsAt), next: nil,
                              taskTimerRunning: false, announce: nil, endedWhileAway: true)
        }
    }
}
