import Foundation

/// 본 앱과 위젯이 함께 쓰는 값. 비밀값(API 키)은 여기에 절대 두지 않는다.
enum AppGroup {
    /// 빌드 설정 APP_GROUP_ID → Info.plist `HYAppGroupID`.
    /// ad-hoc 빌드는 `group.com.hy.hycalendar.timer`, 개인 팀 서명 빌드는 `<TEAMID>.com.hy.hycalendar.timer`.
    static let id: String = {
        let fromPlist = Bundle.main.object(forInfoDictionaryKey: "HYAppGroupID") as? String
        if let fromPlist, !fromPlist.isEmpty, !fromPlist.contains("$(") { return fromPlist }
        return "group.com.hy.hycalendar.timer"
    }()
    static let widgetKind = "HyCalendarTimerWidget"
    /// 위젯이 명령을 넣었음을 본 앱에 알리는 Darwin 알림 이름
    static let commandNotification = "com.hy.hycalendar.timer.command"

    static var defaults: UserDefaults? { UserDefaults(suiteName: id) }

    /// App Group 컨테이너에 실제로 쓰고 읽을 수 있는지(서명·macOS 보호 정책 점검용)
    static func probe() -> String {
        guard let url = FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: id) else {
            return "막힘: 컨테이너 없음 (\(id))"
        }
        let file = url.appendingPathComponent("probe.txt")
        let stamp = ISO8601DateFormatter().string(from: Date())
        do {
            try FileManager.default.createDirectory(at: url, withIntermediateDirectories: true)
            try Data(stamp.utf8).write(to: file, options: .atomic)
            let back = try String(contentsOf: file, encoding: .utf8)
            return back == stamp ? "정상 (\(id))" : "막힘: 읽은 값이 다름 (\(id))"
        } catch {
            return "막힘: \(error.localizedDescription) (\(id))"
        }
    }
}
