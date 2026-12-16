import XCTest
@testable import FortuneTeller

final class DailyFortuneTests: XCTestCase {
    func testWeChatParityAndLocalMidnight() throws {
        let zone = try XCTUnwrap(TimeZone(secondsFromGMT: 8 * 3600))
        let date = try XCTUnwrap(ISO8601DateFormatter().date(from: "2026-12-16T15:59:59Z"))
        let today = DailyFortune(date: date, nickname: "林", focus: 0, timeZone: zone)
        XCTAssertEqual(today.number, 1)
        XCTAssertEqual(today.colorIndex, 2)
        XCTAssertEqual(today.messageIndex, 2)
        let tomorrow = DailyFortune(date: date.addingTimeInterval(1), nickname: "林", focus: 0, timeZone: zone)
        XCTAssertEqual(tomorrow.number, 2)
    }
}