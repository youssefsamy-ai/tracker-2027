import {
  addDays, addMonths, dateRange, daysBetween, formatDate, monthDates, startOfWeek, yearMonths, type DateStr,
} from "./dates";
import type { DailyLog } from "./daily";
import { PRAYERS, type Rec, type Settings } from "./schema";

export type Logs = Map<DateStr, DailyLog>;
export type Prayer = (typeof PRAYERS)[number];
/** true = done, false = not done, null = not recorded */
export type Pick = (log: DailyLog) => boolean | null;

export type Summary = { done: number; notDone: number; unrecorded: number; recorded: number; rate: number | null };

/** Rates use recorded entries only. Future days are left out and empty days are never "not done". */
export function summarize(values: (boolean | null)[]): Summary {
  const done = values.filter((v) => v === true).length;
  const notDone = values.filter((v) => v === false).length;
  const recorded = done + notDone;
  return { done, notDone, recorded, unrecorded: values.length - recorded, rate: recorded ? done / recorded : null };
}

export const upTo = (dates: DateStr[], today: DateStr) => dates.filter((d) => d <= today);

export const habitSummary = (logs: Logs, dates: DateStr[], today: DateStr, pick: Pick) =>
  summarize(upTo(dates, today).map((d) => {
    const log = logs.get(d);
    return log ? pick(log) : null;
  }));

export type PrayerCounts = { onTime: number; late: number; missed: number; unrecorded: number; total: number };

export function prayerCounts(logs: Logs, dates: DateStr[], today: DateStr, prayers: readonly Prayer[] = PRAYERS): PrayerCounts {
  const counts = { onTime: 0, late: 0, missed: 0, unrecorded: 0, total: 0 };
  for (const date of upTo(dates, today)) {
    for (const prayer of prayers) {
      counts[logs.get(date)?.prayers[prayer].status ?? "unrecorded"]++;
      counts.total++;
    }
  }
  return counts;
}

/** A page count decides the goal when there is one; otherwise the checkbox does. */
export const quranMet = (log: DailyLog, goal: number) => (log.quranPages !== null ? log.quranPages >= goal : log.quranDone);

export const withinScreenTarget = (log: DailyLog, target: number | null) =>
  target === null || log.screenMinutes === null ? null : log.screenMinutes <= target;

export const activeSteps = (settings: Settings) => settings.selfCareSteps.filter((s) => !s.archived);

export const weekDates = (date: DateStr, weekStart: number) => {
  const first = startOfWeek(date, weekStart);
  return dateRange(first, addDays(first, 6));
};

/** Completed sessions between two dates, inclusive. Planned ones don't count. */
export const countCompleted = (sessions: { date: DateStr; completed: boolean }[], dates: DateStr[]) =>
  sessions.filter((s) => s.completed && s.date >= dates[0]! && s.date <= dates.at(-1)!).length;

/** Minutes per km, or null unless both numbers are usable. */
export function pace(distanceKm: number | null, minutes: number | null): string | null {
  if (!distanceKm || !minutes) return null;
  const seconds = Math.round((minutes * 60) / distanceKm);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")} /km`;
}

export const booksCompletedIn = (books: Rec<"books">[], period: string) =>
  books.filter((b) => b.status === "completed" && b.completedDate?.startsWith(period)).length;

/** Adds up several entries on the same day; days without a value are absent. */
export function totalsByDate<T extends { date: DateStr }>(rows: T[], value: (row: T) => number | null): Map<DateStr, number> {
  const totals = new Map<DateStr, number>();
  for (const row of rows) {
    const v = value(row);
    if (v !== null) totals.set(row.date, (totals.get(row.date) ?? 0) + v);
  }
  return totals;
}

export type Span = "day" | "week" | "month";
export type Point = { key: string; label: string; title: string; value: number | null; note?: string };

/** Chart points. A period with nothing recorded is null, not zero. */
export function trend(
  values: Map<DateStr, number>,
  span: Span,
  combine: "average" | "sum",
  options: { month: string; year: number; anchor: DateStr; weekStart: number },
): Point[] {
  const { month, year, anchor, weekStart } = options;
  const reduce = (dates: DateStr[]) => {
    const found = dates.flatMap((d) => values.get(d) ?? []);
    if (!found.length) return null;
    const sum = found.reduce((a, b) => a + b, 0);
    return combine === "sum" ? sum : sum / found.length;
  };
  if (span === "day") {
    return monthDates(month).map((d) => ({ key: d, label: String(Number(d.slice(8))), title: formatDate(d), value: values.get(d) ?? null }));
  }
  if (span === "month") {
    return yearMonths(year).map((m) => ({
      key: m,
      label: formatDate(`${m}-01`, { month: "short" }).slice(0, 3),
      title: formatDate(`${m}-01`, { month: "long", year: "numeric" }),
      value: reduce(monthDates(m)),
    }));
  }
  const last = startOfWeek(anchor, weekStart);
  return Array.from({ length: 12 }, (_, i) => addDays(last, (i - 11) * 7))
    .filter((first) => addDays(first, 6) >= `${year}-01-01`)
    .map((first) => ({
      key: first,
      label: formatDate(first, { day: "numeric", month: "short" }),
      title: `Week of ${formatDate(first)}`,
      value: reduce(dateRange(first, addDays(first, 6)).filter((d) => d.startsWith(`${year}-`))),
    }));
}

export type DentalStatus = {
  last: Rec<"dentalAppointments"> | null;
  next: Rec<"dentalAppointments"> | null;
  due: DateStr | null;
  daysToDue: number | null;
};

export function dentalStatus(all: Rec<"dentalAppointments">[], intervalMonths: number, today: DateStr): DentalStatus {
  const sorted = [...all].sort((a, b) => (a.date < b.date ? -1 : 1));
  const last = sorted.filter((a) => a.completed).at(-1) ?? null;
  const next = sorted.find((a) => !a.completed && a.date >= today) ?? null;
  const due = last && addMonths(last.date, intervalMonths);
  return { last, next, due, daysToDue: due ? daysBetween(today, due) : null };
}

export const percent = (rate: number | null) => (rate === null ? "No entries yet" : `${Math.round(rate * 100)}%`);
