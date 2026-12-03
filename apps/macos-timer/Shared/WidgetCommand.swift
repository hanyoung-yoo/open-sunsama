import Foundation

/// 위젯 버튼이 본 앱에 맡기는 명령. 위젯 프로세스는 키 없이 이것만 남긴다.
struct WidgetCommand: Codable, Equatable {
    enum Action: String, Codable { case start, stop }

    var id = UUID()
    var action: Action
    var taskId: String?
    var createdAt = Date()
}

/// 명령마다 키를 따로 써서 위젯(쓰기)과 앱(비우기)이 서로의 쓰기를 덮지 않게 한다.
enum CommandQueue {
    static let prefix = "command."
    /// 이보다 오래된 명령은 버린다(앱이 꺼진 사이 눌린 버튼이 나중에 갑자기 실행되지 않게).
    static let maxAge: TimeInterval = 120

    static func enqueue(_ command: WidgetCommand, in defaults: UserDefaults) {
        guard let data = try? JSONEncoder().encode(command) else { return }
        defaults.set(data, forKey: prefix + command.id.uuidString)
    }

    /// 쌓인 명령을 꺼내고 지운다. 오래된 것은 지우기만 한다. 오래된 순서로 돌려준다.
    static func drain(from defaults: UserDefaults, now: Date = Date()) -> [WidgetCommand] {
        var fresh: [WidgetCommand] = []
        for key in defaults.dictionaryRepresentation().keys where key.hasPrefix(prefix) {
            let data = defaults.data(forKey: key)
            defaults.removeObject(forKey: key)
            guard let data, let command = try? JSONDecoder().decode(WidgetCommand.self, from: data) else { continue }
            if now.timeIntervalSince(command.createdAt) <= maxAge { fresh.append(command) }
        }
        return fresh.sorted { $0.createdAt < $1.createdAt }
    }
}
