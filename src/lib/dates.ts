/**
 * Calendar dates are plain "YYYY-MM-DD" strings. Arithmetic runs in UTC purely as
 * calendar maths, so time zones and daylight saving can never shift a stored date.
 */
export type DateStr = string;

const DAY_MS = 86_400_000;
const toUtc = (date: DateStr) => Date.parse(`${date}T00:00:00Z`);
const fromUtc = (ms: number): DateStr => new Date(ms).toISOString().slice(0, 10);

/** The date on the user's own clock. */
export function localDate(now = new Date()): DateStr {
  const pad = (n: number, width = 2) => String(n).padStart(width, "0");
  return `${pad(now.getFullYear(), 4)}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

export const addDays = (date: DateStr, days: number) => fromUtc(toUtc(date) + days * DAY_MS);

/** Whole days from one date to another; negative when `to` is earlier. */
export const daysBetween = (from: DateStr, to: DateStr) =>
  Math.round((toUtc(to) - toUtc(from)) / DAY_MS);

/** weekStart: 0 = Sunday … 6 = Saturday */
export function startOfWeek(date: DateStr, weekStart: number): DateStr {
  const weekday = new Date(toUtc(date)).getUTCDay();
  return addDays(date, -((weekday - weekStart + 7) % 7));
}

export const daysInMonth = (year: number, month: number) =>
  new Date(Date.UTC(year, month, 0)).getUTCDate();

export function formatDate(
  date: DateStr,
  options: Intl.DateTimeFormatOptions = { day: "numeric", month: "long", year: "numeric" },
) {
  return new Intl.DateTimeFormat("en-GB", { ...options, timeZone: "UTC" }).format(toUtc(date));
}

export type YearStatus =
  | { phase: "before"; daysUntil: number; total: number }
  | { phase: "during"; dayNumber: number; total: number }
  | { phase: "after"; total: number };

export function yearStatus(today: DateStr, year: number): YearStatus {
  const first = `${year}-01-01`;
  const last = `${year}-12-31`;
  const total = daysBetween(first, last) + 1;
  if (today < first) return { phase: "before", daysUntil: daysBetween(today, first), total };
  if (today > last) return { phase: "after", total };
  return { phase: "during", dayNumber: daysBetween(first, today) + 1, total };
}

/** "today", "in 3 days", "2 days ago" */
export function relativeDay(today: DateStr, date: DateStr): string {
  const n = daysBetween(today, date);
  const size = `${Math.abs(n)} ${Math.abs(n) === 1 ? "day" : "days"}`;
  return n === 0 ? "today" : n > 0 ? `in ${size}` : `${size} ago`;
}

/** "YYYY-MM" */
export type MonthStr = string;

export const monthOf = (date: DateStr): MonthStr => date.slice(0, 7);

export function dateRange(from: DateStr, to: DateStr): DateStr[] {
  return Array.from({ length: Math.max(0, daysBetween(from, to) + 1) }, (_, i) => addDays(from, i));
}

export function monthDates(month: MonthStr): DateStr[] {
  const [y, m] = month.split("-").map(Number) as [number, number];
  return dateRange(`${month}-01`, `${month}-${daysInMonth(y, m)}`);
}

export const yearMonths = (year: number): MonthStr[] =>
  Array.from({ length: 12 }, (_, i) => `${year}-${String(i + 1).padStart(2, "0")}`);

/** 30 November plus 3 months is 28 February: the day never spills into the next month. */
export function addMonths(date: DateStr, months: number): DateStr {
  const [y, m, d] = date.split("-").map(Number) as [number, number, number];
  const index = y * 12 + (m - 1) + months;
  const year = Math.floor(index / 12);
  const month = (index % 12) + 1;
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${year}-${pad(month)}-${pad(Math.min(d, daysInMonth(year, month)))}`;
}

export const clampDate = (date: DateStr, min: DateStr, max: DateStr) => (date < min ? min : date > max ? max : date);
