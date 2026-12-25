import Foundation

// 주의 시작일 계산. 서버의 thisMonday/nextMonday와 같은 기준이어야 하므로
// 한 곳에 모아 두고 테스트한다. Foundation만 쓰므로 단독으로 컴파일된다.
enum WeekDate {
    // "this" 또는 "next" 주의 월요일을 yyyy-MM-dd로 돌려준다.
    static func monday(_ week: String, today: Date = Date()) -> String {
        var calendar = Calendar(identifier: .gregorian)
        calendar.firstWeekday = 2 // 월요일 시작. 기본값(일요일)이면 주가 하루 밀린다.
        let start = calendar.dateInterval(of: .weekOfYear, for: today)?.start ?? today
        let target = calendar.date(byAdding: .day, value: week == "next" ? 7 : 0, to: start) ?? start
        return formatter.string(from: target)
    }

    private static let formatter: DateFormatter = {
        let formatter = DateFormatter()
        formatter.locale = Locale(identifier: "en_US_POSIX")
        formatter.dateFormat = "yyyy-MM-dd"
        return formatter
    }()
}
