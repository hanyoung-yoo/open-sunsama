import AppIntents
import Foundation
import WidgetKit

/// 위젯 버튼 동작. 이 코드는 위젯 프로세스에서 돌며 API 키를 갖지 않는다.
/// 명령을 App Group에 남기고 Darwin 알림으로 본 앱을 깨우면, 본 앱이 Keychain의 키로 서버를 부른다.
enum WidgetBridge {
    struct AppNotRunning: Error, CustomLocalizedStringResourceConvertible {
        var localizedStringResource: LocalizedStringResource { "HyCalendar 타이머 앱을 먼저 실행해 주세요" }
    }

    static func send(_ action: WidgetCommand.Action, taskId: String?) throws {
        guard let defaults = AppGroup.defaults else { throw AppNotRunning() }
        if let beat = WidgetSnapshot.appHeartbeat(in: defaults), Date().timeIntervalSince(beat) > 90 {
            throw AppNotRunning()
        }
        CommandQueue.enqueue(WidgetCommand(action: action, taskId: taskId), in: defaults)
        CFNotificationCenterPostNotification(CFNotificationCenterGetDarwinNotifyCenter(),
                                             CFNotificationName(AppGroup.commandNotification as CFString),
                                             nil, nil, true)
        // 앱이 서버 결과로 다시 그리기 전까지 누른 결과를 먼저 보여 준다.
        if var snap = WidgetSnapshot.load(from: defaults) {
            switch action {
            case .stop:
                snap.isRunning = false
                snap.mode = .idle
                snap.phase = nil
                snap.phaseEnd = nil
                snap.timerReference = nil
            case .start:
                if let id = taskId {
                    let title = snap.today.first { $0.id == id }?.title ?? snap.task?.title ?? "할 일"
                    snap.task = .init(id: id, title: title)
                }
                snap.isRunning = true
            }
            snap.save(to: defaults)
        }
        WidgetCenter.shared.reloadAllTimelines()
    }
}

struct StartTaskIntent: AppIntent {
    static var title: LocalizedStringResource = "할 일 타이머 시작"
    static var description = IntentDescription("HyCalendar 타이머로 이 할 일을 시작해요.")
    static var isDiscoverable = false

    @Parameter(title: "할 일 ID")
    var taskId: String

    init() {}
    init(taskId: String) { self.taskId = taskId }

    func perform() async throws -> some IntentResult {
        try WidgetBridge.send(.start, taskId: taskId)
        return .result()
    }
}

struct StopTimerIntent: AppIntent {
    static var title: LocalizedStringResource = "타이머 정지"
    static var description = IntentDescription("HyCalendar 타이머를 멈춰요.")
    static var isDiscoverable = false

    init() {}

    func perform() async throws -> some IntentResult {
        try WidgetBridge.send(.stop, taskId: nil)
        return .result()
    }
}
