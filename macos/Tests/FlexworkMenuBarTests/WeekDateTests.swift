import Foundation

// 주 시작일 계산 검증. 앱을 며칠씩 켜 둬도 "이번 주"가 밀리지 않으려면
// 이 계산이 서버의 thisMonday/nextMonday와 정확히 같아야 한다.
@main
struct WeekDateTests {
    static func main() {
        // 같은 주의 어느 날에서 출발해도 월요일은 하나다.
        expect("this", "2026-12-21", "2026-12-21", "월요일 당일")
        expect("this", "2026-12-23", "2026-12-21", "수요일")
        expect("this", "2026-12-25", "2026-12-21", "금요일")
        expect("this", "2026-12-26", "2026-12-21", "토요일")
        // 일요일은 다음 주가 아니라 직전 월요일의 주에 속한다.
        // Calendar의 firstWeekday 기본값(일요일)을 쓰면 여기서 하루 밀린다.
        expect("this", "2026-12-27", "2026-12-21", "일요일")
        // 다음 주는 7일 뒤. 해를 넘겨도 맞아야 한다.
        expect("next", "2026-12-21", "2026-12-28", "다음 주")
        expect("next", "2026-12-27", "2026-12-28", "일요일의 다음 주")
        expect("this", "2027-01-01", "2026-12-28", "해를 넘긴 금요일")
        expect("next", "2027-01-01", "2027-01-04", "해를 넘긴 다음 주")
        print("Week date checks passed")
    }

    static func expect(_ week: String, _ today: String, _ want: String, _ what: String) {
        let got = WeekDate.monday(week, today: date(today))
        precondition(got == want, "\(what): \(got) != \(want)")
    }

    static func date(_ iso: String) -> Date {
        let formatter = DateFormatter()
        formatter.locale = Locale(identifier: "en_US_POSIX")
        formatter.dateFormat = "yyyy-MM-dd HH:mm"
        return formatter.date(from: "\(iso) 12:00")!
    }
}
