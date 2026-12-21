import { addDays } from "./schedule";
import { getHolidayCache, saveHolidayCache } from "./db";

// 공휴일 조회. 공공데이터포털의 한국천문연구원 특일 정보(getRestDeInfo)를 쓴다.
// 이 API만 설날과 추석처럼 음력으로 움직이는 날, 대체공휴일, 임시공휴일까지 알려준다.
//
// 키가 없거나 호출이 실패하면 날짜가 고정된 공휴일 표로 떨어진다. 폴백이 있어야
// 인터넷이 끊기거나 키가 만료돼도 신청서 작성 자체는 막히지 않는다. 다만 폴백은
// 음력 공휴일과 대체공휴일을 모르므로, 그런 주에는 사용자가 직접 지정해야 한다.

const ENDPOINT =
  "https://apis.data.go.kr/B090041/openapi/service/SpcdeInfoService/getRestDeInfo";

// 월 단위 조회 결과를 보관하는 기간. 임시공휴일이 뒤늦게 지정되는 일이 있어
// 영구 보관하지 않는다. 만료돼도 호출이 실패하면 보관분을 그대로 쓴다.
const CACHE_TTL_MS = 7 * 24 * 60 * 60 * 1000;

const FETCH_TIMEOUT_MS = 5000;

// 날짜가 고정된 공휴일(폴백 전용). 음력 공휴일과 대체공휴일은 여기 담을 수 없다.
const FIXED_HOLIDAYS: Record<string, string> = {
  "01-01": "신정",
  "03-01": "삼일절",
  "05-05": "어린이날",
  "06-06": "현충일",
  "08-15": "광복절",
  "10-03": "개천절",
  "10-09": "한글날",
  "12-25": "기독탄신일",
};

export interface HolidayMonth {
  fetchedAt: string; // ISO 일시
  days: Record<string, string>; // "2026-12-25" -> "기독탄신일"
}

export type HolidayCache = Record<string, HolidayMonth>; // "2026-12" -> ...

function monthKey(iso: string): string {
  return iso.slice(0, 7);
}

function isFresh(entry: HolidayMonth): boolean {
  const at = Date.parse(entry.fetchedAt);
  return Number.isFinite(at) && Date.now() - at < CACHE_TTL_MS;
}

function fixedFor(month: string): Record<string, string> {
  const year = month.slice(0, 4);
  const mm = month.slice(5, 7);
  const days: Record<string, string> = {};
  for (const [md, name] of Object.entries(FIXED_HOLIDAYS)) {
    if (md.slice(0, 2) === mm) days[`${year}-${md}`] = name;
  }
  return days;
}

// API 응답의 items.item 은 결과가 1건이면 배열이 아니라 객체로 온다.
function toArray(value: unknown): unknown[] {
  if (Array.isArray(value)) return value;
  return value ? [value] : [];
}

async function fetchMonth(month: string): Promise<Record<string, string> | null> {
  const key = process.env.HOLIDAY_API_KEY?.trim();
  if (!key) return null;

  const url = new URL(ENDPOINT);
  // 공공데이터포털이 주는 "디코딩" 키를 넣는다. URLSearchParams 가 인코딩하므로
  // 인코딩된 키를 넣으면 이중 인코딩돼 SERVICE_KEY_IS_NOT_REGISTERED_ERROR 가 난다.
  url.searchParams.set("serviceKey", key);
  url.searchParams.set("solYear", month.slice(0, 4));
  url.searchParams.set("solMonth", month.slice(5, 7));
  url.searchParams.set("numOfRows", "50");
  url.searchParams.set("_type", "json");

  const response = await fetch(url, {
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
  });
  if (!response.ok) throw new Error(`특일 정보 API ${response.status}`);

  // 키가 틀리면 200에 XML 에러 본문이 오므로 JSON 파싱 실패로 걸러진다.
  const body = (await response.json()) as {
    response?: { header?: { resultCode?: string; resultMsg?: string }; body?: { items?: unknown } };
  };
  const code = body.response?.header?.resultCode;
  if (code !== "00") throw new Error(`특일 정보 API resultCode=${code} ${body.response?.header?.resultMsg ?? ""}`);

  const items = toArray((body.response?.body?.items as { item?: unknown } | undefined)?.item);
  const days: Record<string, string> = {};
  for (const raw of items) {
    const item = raw as { locdate?: number | string; dateName?: string; isHoliday?: string };
    if (item.isHoliday !== "Y") continue;
    const locdate = String(item.locdate ?? "");
    if (!/^\d{8}$/.test(locdate)) continue;
    days[`${locdate.slice(0, 4)}-${locdate.slice(4, 6)}-${locdate.slice(6, 8)}`] =
      item.dateName?.trim() || "공휴일";
  }
  return days;
}

// 한 달치 공휴일. 보관분이 신선하면 그대로 쓰고, 아니면 API를 부른다.
// 호출이 실패하면 만료된 보관분 → 고정 공휴일 표 순으로 떨어진다.
async function monthHolidays(month: string, cache: HolidayCache): Promise<{
  days: Record<string, string>;
  fetched: boolean;
}> {
  const cached = cache[month];
  if (cached && isFresh(cached)) return { days: cached.days, fetched: false };

  try {
    const days = await fetchMonth(month);
    if (days) return { days, fetched: true };
  } catch (error) {
    // console 출력은 logger가 logs/ 로 받아 적는다.
    console.warn(`[holiday] ${month} 조회 실패:`, error instanceof Error ? error.message : error);
  }
  if (cached) return { days: cached.days, fetched: false };
  return { days: fixedFor(month), fetched: false };
}

// periodStart 부터 count 일간의 공휴일. 키는 날짜, 값은 공휴일 이름.
export async function getHolidays(
  periodStart: string,
  count = 5
): Promise<Record<string, string>> {
  const dates = Array.from({ length: count }, (_, i) => addDays(periodStart, i));
  const months = [...new Set(dates.map(monthKey))];

  const cache = await getHolidayCache();
  const next: HolidayCache = { ...cache };
  let changed = false;

  const all: Record<string, string> = {};
  for (const month of months) {
    const { days, fetched } = await monthHolidays(month, cache);
    Object.assign(all, days);
    if (fetched) {
      next[month] = { fetchedAt: new Date().toISOString(), days };
      changed = true;
    }
  }
  if (changed) await saveHolidayCache(next);

  const result: Record<string, string> = {};
  for (const date of dates) if (all[date]) result[date] = all[date];
  return result;
}
