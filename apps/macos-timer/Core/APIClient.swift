import Foundation

struct APIError: LocalizedError, Equatable {
    let message: String
    let status: Int?

    var errorDescription: String? { message }
}

/// Open Sunsama REST API. 라우트는 루트(`/tasks` …)에 있고 인증은 `Authorization: Bearer <API 키>`.
final class APIClient {
    let baseURL: URL
    private let apiKey: String
    private let session: URLSession

    init(baseURL: URL, apiKey: String, session: URLSession = .shared) {
        self.baseURL = baseURL
        self.apiKey = apiKey
        self.session = session
    }

    // MARK: 태스크 타이머

    func activeTimer() async throws -> TaskItem? {
        try await send("GET", "/tasks/timer/active", as: TaskItem.self)
    }

    /// 오늘 할 일. `scheduledDate=`는 서버가 무시하므로 `date=`를 쓴다.
    func tasks(on day: String) async throws -> [TaskItem] {
        try await send("GET", "/tasks", query: [
            URLQueryItem(name: "date", value: day),
            URLQueryItem(name: "limit", value: "100"),
        ], as: [TaskItem].self) ?? []
    }

    func task(id: String) async throws -> TaskItem? {
        try await send("GET", "/tasks/\(id)", as: TaskItem.self)
    }

    @discardableResult
    func startTimer(taskId: String) async throws -> TaskItem? {
        try await send("POST", "/tasks/\(taskId)/timer/start", as: TaskItem.self)
    }

    @discardableResult
    func stopTimer(taskId: String) async throws -> TaskItem? {
        try await send("POST", "/tasks/\(taskId)/timer/stop", as: TaskItem.self)
    }

    // MARK: 뽀모도로 기록(focus_sessions)

    func focusSessions(from: Date, to: Date) async throws -> [FocusSessionDTO] {
        try await send("GET", "/focus-sessions", query: [
            URLQueryItem(name: "from", value: JSONCoding.isoString(from)),
            URLQueryItem(name: "to", value: JSONCoding.isoString(to)),
            URLQueryItem(name: "limit", value: "50"),
        ], as: [FocusSessionDTO].self) ?? []
    }

    func createFocusSession(taskId: String?, kind: Phase, targetMins: Int, startedAt: Date) async throws -> FocusSessionDTO {
        struct Body: Encodable { let taskId: String?; let kind: String; let targetMins: Int; let startedAt: String }
        let body = Body(taskId: taskId, kind: kind.rawValue, targetMins: targetMins, startedAt: JSONCoding.isoString(startedAt))
        guard let row = try await send("POST", "/focus-sessions", body: body, as: FocusSessionDTO.self) else {
            throw APIError(message: "서버가 기록을 돌려주지 않았어요", status: nil)
        }
        return row
    }

    func finishFocusSession(id: String, status: SessionStatus, endedAt: Date) async throws {
        struct Body: Encodable { let status: String; let endedAt: String }
        _ = try await send("PATCH", "/focus-sessions/\(id)",
                           body: Body(status: status.rawValue, endedAt: JSONCoding.isoString(endedAt)),
                           as: FocusSessionDTO.self)
    }

    // MARK: 사용자

    func profile() async throws -> UserProfile? {
        try await send("GET", "/auth/me", as: UserProfile.self)
    }

    // MARK: 공통

    private struct Envelope<T: Decodable>: Decodable {
        struct Failure: Decodable { let message: String? }
        let success: Bool?
        let data: T?
        let error: Failure?
    }

    func url(for path: String, query: [URLQueryItem] = []) -> URL? {
        guard var comps = URLComponents(url: baseURL, resolvingAgainstBaseURL: false) else { return nil }
        let base = comps.path.hasSuffix("/") ? String(comps.path.dropLast()) : comps.path
        comps.path = base + path
        if !query.isEmpty { comps.queryItems = query }
        return comps.url
    }

    private func send<T: Decodable>(
        _ method: String, _ path: String, query: [URLQueryItem] = [],
        body: (any Encodable)? = nil, as: T.Type
    ) async throws -> T? {
        guard let url = url(for: path, query: query) else {
            throw APIError(message: "서버 주소가 올바르지 않아요", status: nil)
        }
        var req = URLRequest(url: url, timeoutInterval: 15)
        req.httpMethod = method
        req.setValue("Bearer \(apiKey)", forHTTPHeaderField: "Authorization")
        req.setValue("application/json", forHTTPHeaderField: "Accept")
        if let body {
            req.setValue("application/json", forHTTPHeaderField: "Content-Type")
            req.httpBody = try JSONEncoder().encode(body)
        }
        let (data, response): (Data, URLResponse)
        do {
            (data, response) = try await session.data(for: req)
        } catch {
            throw APIError(message: "서버에 연결할 수 없어요 (\(error.localizedDescription))", status: nil)
        }
        let status = (response as? HTTPURLResponse)?.statusCode ?? 0
        let envelope = try? JSONCoding.decoder().decode(Envelope<T>.self, from: data)
        guard (200..<300).contains(status) else {
            let detail = envelope?.error?.message ?? HTTPURLResponse.localizedString(forStatusCode: status)
            let prefix = status == 401 ? "API 키를 확인해 주세요" : "요청이 실패했어요"
            throw APIError(message: "\(prefix) (\(status): \(detail))", status: status)
        }
        do {
            return try JSONCoding.decoder().decode(Envelope<T>.self, from: data).data
        } catch {
            throw APIError(message: "응답을 읽을 수 없어요 (\(error.localizedDescription))", status: status)
        }
    }
}
