import Foundation

/// 본 앱과 위젯이 함께 쓰는 값. 비밀값(API 키)은 여기에 절대 두지 않는다.
enum AppGroup {
    static let id = "group.com.hy.hycalendar.timer"
    static let widgetKind = "HyCalendarTimerWidget"
    /// 위젯이 명령을 넣었음을 본 앱에 알리는 Darwin 알림 이름
    static let commandNotification = "com.hy.hycalendar.timer.command"

    static var defaults: UserDefaults? { UserDefaults(suiteName: id) }
}
