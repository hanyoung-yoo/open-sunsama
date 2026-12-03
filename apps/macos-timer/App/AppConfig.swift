import Foundation

enum TimerMode: String, CaseIterable, Identifiable {
    case pomodoro, normal
    var id: String { rawValue }
    var label: String { self == .pomodoro ? "뽀모도로" : "일반" }
}

/// 비밀이 아닌 설정만 UserDefaults에 둔다. API 키는 KeychainStore.
enum AppConfig {
    static let defaultServerURL = "https://s-macbook-air.tail55f774.ts.net:4444"
    private static let d = UserDefaults.standard

    static var serverURLString: String {
        get { d.string(forKey: "serverURL") ?? defaultServerURL }
        set { d.set(newValue.trimmingCharacters(in: .whitespacesAndNewlines), forKey: "serverURL") }
    }

    static var serverURL: URL? {
        guard let url = URL(string: serverURLString), let scheme = url.scheme, ["http", "https"].contains(scheme),
              url.host != nil else { return nil }
        return url
    }

    static var mode: TimerMode {
        get { TimerMode(rawValue: d.string(forKey: "mode") ?? "") ?? .pomodoro }
        set { d.set(newValue.rawValue, forKey: "mode") }
    }

    static var selectedTaskId: String? {
        get { d.string(forKey: "selectedTaskId") }
        set { d.set(newValue, forKey: "selectedTaskId") }
    }

    static var floatingVisible: Bool {
        get { d.object(forKey: "floatingVisible") as? Bool ?? true }
        set { d.set(newValue, forKey: "floatingVisible") }
    }

    /// 뽀모도로 소유 장부(어떤 세션을 이 앱이 시작했는지)
    static var supportDirectory: URL {
        let base = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0]
        return base.appendingPathComponent("HyCalendarTimer", isDirectory: true)
    }
}

/// PomodoroCoordinator가 부르는 서버 동작을 APIClient로 채운다.
final class APIBackend: PomodoroBackend {
    private let client: () -> APIClient?

    init(client: @escaping () -> APIClient?) { self.client = client }

    private func api() throws -> APIClient {
        guard let c = client() else { throw APIError(message: "설정에서 서버 주소와 API 키를 입력해 주세요", status: nil) }
        return c
    }

    func createSession(taskId: String, kind: Phase, targetMins: Int, startedAt: Date) async throws -> String {
        try await api().createFocusSession(taskId: taskId, kind: kind, targetMins: targetMins, startedAt: startedAt).id
    }

    func finishSession(id: String, status: SessionStatus, endedAt: Date) async throws {
        try await api().finishFocusSession(id: id, status: status, endedAt: endedAt)
    }

    func setTaskTimer(taskId: String, running: Bool) async throws {
        let api = try api()
        if running { try await api.startTimer(taskId: taskId) } else { try await api.stopTimer(taskId: taskId) }
    }
}
