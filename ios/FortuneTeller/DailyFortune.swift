import Foundation

struct DailyFortune {
    let number: Int
    let colorIndex: Int
    let messageIndex: Int

    init(date: Date, nickname: String, focus: Int, timeZone: TimeZone = .current) {
        var calendar = Calendar(identifier: .gregorian)
        calendar.timeZone = timeZone
        let components = calendar.dateComponents([.year, .month, .day], from: date)
        calendar.timeZone = TimeZone(secondsFromGMT: 0)!
        let day = Int(calendar.date(from: components)!.timeIntervalSince1970 / 86400)
        let seed = nickname.trimmingCharacters(in: .whitespacesAndNewlines).unicodeScalars.reduce(0) {
            ($0 * 31 + Int($1.value)) % 100003
        }
        let value = day + seed + focus * 13
        number = value % 99 + 1
        colorIndex = value % 7
        messageIndex = focus * 5 + value % 5
    }
}