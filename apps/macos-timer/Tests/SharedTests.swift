import XCTest

final class SharedTests: XCTestCase {
    func testTimerMathMatchesServer() {
        let now = Date(timeIntervalSince1970: 1000)
        XCTAssertEqual(TimerMath.seconds(timerStartedAt: now - 30, accumulatedSeconds: 90, actualMins: 2, now: now), 120)
        XCTAssertEqual(TimerMath.seconds(timerStartedAt: nil, accumulatedSeconds: 90, actualMins: 2, now: now), 90)
        // 실제 시간을 손으로 고쳤으면 분이 이긴다.
        XCTAssertEqual(TimerMath.seconds(timerStartedAt: nil, accumulatedSeconds: 90, actualMins: 10, now: now), 600)
        XCTAssertEqual(TimerMath.format(65), "01:05")
        XCTAssertEqual(TimerMath.format(3725), "1:02:05")
    }

    func testDecodesServerDates() throws {
        let json = #"{"id":"a","taskId":null,"kind":"focus","startedAt":"2026-12-03T01:02:03.456Z","endedAt":null,"targetMins":25,"status":"running"}"#
        let dto = try JSONCoding.decoder().decode(FocusSessionDTO.self, from: Data(json.utf8))
        XCTAssertEqual(dto.session?.isRunning, true)
        XCTAssertEqual(JSONCoding.parseDate("2026-12-03T01:02:03Z")?.timeIntervalSince1970, 1796259723)
    }

    func testCommandQueueDrainsOnceAndDropsStale() throws {
        let suite = "test.\(UUID().uuidString)"
        let d = try XCTUnwrap(UserDefaults(suiteName: suite))
        defer { d.removePersistentDomain(forName: suite) }
        let now = Date()
        CommandQueue.enqueue(WidgetCommand(action: .start, taskId: "t1", createdAt: now - 1), in: d)
        CommandQueue.enqueue(WidgetCommand(action: .stop, taskId: nil, createdAt: now - 600), in: d)
        let drained = CommandQueue.drain(from: d, now: now)
        XCTAssertEqual(drained.map(\.action), [.start])
        XCTAssertTrue(CommandQueue.drain(from: d, now: now).isEmpty)
    }

    func testAPIClientKeepsBasePath() {
        let c = APIClient(baseURL: URL(string: "https://host:4444/base/")!, apiKey: "x")
        XCTAssertEqual(c.url(for: "/tasks", query: [URLQueryItem(name: "date", value: "2026-12-03")])?.absoluteString,
                       "https://host:4444/base/tasks?date=2026-12-03")
    }
}
