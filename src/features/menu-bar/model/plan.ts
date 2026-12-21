import { applyTemplate, type Template } from "./template";
import {
  addDays, END_OPTIONS, nextMonday, START_OPTIONS, thisMonday,
  applyHolidays, balanceToTarget, changeMode, DAY_MODE_LABEL, fillFromHiworks, parseWorkCalendar,
  type DayEntry, type DayMode, type Entry, type Settings,
} from "@/lib/schedule";

// 그 주의 월요일. 라우트가 공휴일을 먼저 조회해야 해서 따로 뽑아 둔다.
export function periodStartFor(week: "this" | "next"): string {
  return week === "this" ? thisMonday() : nextMonday();
}

// 저장본이 있으면 그걸 쓰고, 없으면 마지막에 고른 템플릿을 깐다.
// 템플릿도 없을 때만 앱 기본 일정으로 떨어진다.
// holidays는 새로 만드는 일정에만 반영한다. 저장본은 사용자가 확정한 것이라
// 나중에 공휴일로 밝혀져도 멋대로 바꾸지 않는다.
export function weekPlan(
  week: "this" | "next",
  entries: Entry[],
  settings: Settings,
  template: Template | null = null,
  holidays: Record<string, string> = {}
) {
  const periodStart = periodStartFor(week);
  const saved = entries.find((entry) => entry.periodStart === periodStart);
  return {
    periodStart, periodEnd: addDays(periodStart, 4),
    applyDate: saved?.applyDate ?? addDays(periodStart, -3),
    days: saved?.days ?? applyHolidays(applyTemplate(periodStart, template), holidays),
    settings: saved?.settings ?? settings,
    saved: Boolean(saved), startOptions: START_OPTIONS, endOptions: END_OPTIONS,
  };
}



export function validDays(value: unknown): value is DayEntry[] {
  return Array.isArray(value) && value.length === 5 && value.every((day) =>
    day && typeof day === "object" &&
    typeof day.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(day.date) &&
    typeof day.weekday === "string" && Object.prototype.hasOwnProperty.call(DAY_MODE_LABEL, day.mode) &&
    (START_OPTIONS.includes(day.start) || day.start === "14:00") &&
    (END_OPTIONS.includes(day.end) || day.end === "13:00") &&
    (day.holidayText === undefined || typeof day.holidayText === "string")
  );
}

export function transformDays(input: unknown): DayEntry[] {
  const body = input as Record<string, unknown> | null;
  if (!body || !validDays(body.days)) throw new Error("월~금 일정이 필요합니다.");
  const days = body.days;
  if (body.action === "balance") {
    const result = balanceToTarget(days);
    if (!result.ok) throw new Error(result.error);
    return result.days;
  }
  if (body.action === "mode" && Number.isInteger(body.index) &&
      Number(body.index) >= 0 && Number(body.index) < 5 &&
      typeof body.mode === "string" && Object.prototype.hasOwnProperty.call(DAY_MODE_LABEL, body.mode)) {
    return days.map((day, index) => index === body.index ? changeMode(day, body.mode as DayMode) : day);
  }
  if (body.action === "hiworks") {
    if (!Array.isArray((body.calendar as { data?: { user_work_data?: unknown } })?.data?.user_work_data)) {
      throw new Error("Hiworks 근태 응답을 확인할 수 없습니다.");
    }
    return fillFromHiworks(days, parseWorkCalendar(body.calendar));
  }
  throw new Error("지원하지 않는 일정 작업입니다.");
}
