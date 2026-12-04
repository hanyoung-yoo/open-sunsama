import Foundation

/// 서버 Task 중 이 앱이 쓰는 필드만.
struct TaskItem: Decodable, Identifiable, Equatable {
    let id: String
    var title: String
    var scheduledDate: String?
    var completedAt: Date?
    var timerStartedAt: Date?
    var timerAccumulatedSeconds: Int?
    var actualMins: Int?
    var estimatedMins: Int?
    var position: Int?

    var isRunning: Bool { timerStartedAt != nil }
    var isCompleted: Bool { completedAt != nil }

    func loggedSeconds(at now: Date) -> Int {
        TimerMath.seconds(
            timerStartedAt: timerStartedAt,
            accumulatedSeconds: timerAccumulatedSeconds ?? 0,
            actualMins: actualMins,
            now: now
        )
    }
}

struct FocusSessionDTO: Decodable, Equatable {
    let id: String
    let taskId: String?
    let kind: String
    let startedAt: Date
    let endedAt: Date?
    let targetMins: Int
    let status: String

    var session: ServerSession? {
        guard let phase = Phase(rawValue: kind), let status = SessionStatus(rawValue: status) else { return nil }
        return ServerSession(id: id, taskId: taskId, kind: phase, startedAt: startedAt,
                             targetMins: targetMins, status: status, endedAt: endedAt)
    }
}

struct UserProfile: Decodable {
    struct Preferences: Decodable {
        struct Pomodoro: Decodable {
            var focusMins: Int?
            var breakMins: Int?
        }
        var pomodoro: Pomodoro?
    }

    let id: String
    var name: String?
    var timezone: String?
    var preferences: Preferences?

    /// 웹과 같은 기본값(25/5)에 사용자 설정을 덮는다.
    var pomodoroSettings: PomodoroSettings {
        var s = PomodoroSettings()
        if let f = preferences?.pomodoro?.focusMins, f > 0 { s.focusMins = f }
        if let b = preferences?.pomodoro?.breakMins, b > 0 { s.breakMins = b }
        return s
    }
}

enum JSONCoding {
    static func decoder() -> JSONDecoder {
        let d = JSONDecoder()
        d.dateDecodingStrategy = .custom { decoder in
            let c = try decoder.singleValueContainer()
            let raw = try c.decode(String.self)
            if let date = parseDate(raw) { return date }
            throw DecodingError.dataCorruptedError(in: c, debugDescription: "날짜 형식을 읽을 수 없어요: \(raw)")
        }
        return d
    }

    static func parseDate(_ raw: String) -> Date? {
        let frac = ISO8601DateFormatter()
        frac.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
        if let d = frac.date(from: raw) { return d }
        let plain = ISO8601DateFormatter()
        plain.formatOptions = [.withInternetDateTime]
        return plain.date(from: raw)
    }

    static func isoString(_ date: Date) -> String {
        let f = ISO8601DateFormatter()
        f.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
        return f.string(from: date)
    }

    /// 로컬 날짜 YYYY-MM-DD
    static func localDay(_ date: Date, calendar: Calendar = .current) -> String {
        let c = calendar.dateComponents([.year, .month, .day], from: date)
        return String(format: "%04d-%02d-%02d", c.year ?? 0, c.month ?? 0, c.day ?? 0)
    }
}
