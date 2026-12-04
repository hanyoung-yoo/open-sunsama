import Foundation

/// 위젯이 그리는 화면 상태. 본 앱이 서버에서 받아 만든 뒤 App Group에 쓴다.
/// 위젯은 서버를 직접 부르지 않으므로 API 키가 필요 없다.
struct WidgetSnapshot: Codable, Equatable {
    enum Mode: String, Codable { case idle, timer, pomodoro, externalPomodoro }

    struct TaskRef: Codable, Equatable, Identifiable {
        let id: String
        let title: String
    }

    var mode: Mode = .idle
    var task: TaskRef?
    var isRunning = false
    /// 일반 타이머가 돌 때 `now - 경과`. `Text(date, style: .timer)`가 여기서부터 센다.
    var timerReference: Date?
    /// 멈춘 상태에서 보여 줄 누적 초
    var elapsedSeconds = 0
    /// "focus" | "break"
    var phase: String?
    var phaseStart: Date?
    var phaseEnd: Date?
    /// 오늘 미완료 할 일(최대 3개)
    var today: [TaskRef] = []
    var configured = false
    var updatedAt = Date.distantPast

    static let storageKey = "widgetSnapshot"
    static let heartbeatKey = "appHeartbeat"

    static func load(from defaults: UserDefaults? = AppGroup.defaults) -> WidgetSnapshot? {
        guard let data = defaults?.data(forKey: storageKey) else { return nil }
        return try? JSONDecoder().decode(WidgetSnapshot.self, from: data)
    }

    func save(to defaults: UserDefaults? = AppGroup.defaults) {
        guard let defaults, let data = try? JSONEncoder().encode(self) else { return }
        defaults.set(data, forKey: Self.storageKey)
    }

    /// 본 앱이 살아 있다는 표시. 위젯 버튼은 앱이 처리하므로 앱이 꺼져 있으면 알려 준다.
    static func appHeartbeat(in defaults: UserDefaults? = AppGroup.defaults) -> Date? {
        defaults?.object(forKey: heartbeatKey) as? Date
    }

    static func touchHeartbeat(in defaults: UserDefaults? = AppGroup.defaults, now: Date = Date()) {
        defaults?.set(now, forKey: heartbeatKey)
    }
}
