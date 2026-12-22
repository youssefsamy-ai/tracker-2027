import type { BackupData } from "./backup";
import type { DailyLog } from "./daily";
import { addDays, dateRange, daysBetween, startOfWeek, type DateStr } from "./dates";
import { areaOf } from "./planner";
import { habits } from "./reports";
import { AREA_IDS, PRAYERS, type AreaId, type Settings } from "./schema";
import type { Logs, Pick } from "./stats";

type Check = { area: AreaId; done: boolean | null };
type DayActivity = { checks: Check[]; checkIns: number; recorded: number; tasks: number; areas: Set<AreaId> };

const HABIT_AREA: Record<string, AreaId> = { quran: "deen", taraweeh: "deen", screen: "mental", creatine: "health", finance: "finance" };

export type Year = {
  days: Map<DateStr, DayActivity>;
  /** Every day of the year up to today. */
  elapsed: DateStr[];
};

/** One pass over every record. All the numbers on the yearly dashboard read from this. */
export function buildYear(data: BackupData, logs: Logs, settings: Settings, today: DateStr): Year {
  const first = `${settings.year}-01-01`;
  const last = `${settings.year}-12-31`;
  const elapsed = dateRange(first, today < last ? today : last);
  const daily = habits(settings);

  const on = <T extends { date: DateStr | null }>(rows: T[]) => new Set(rows.flatMap((r) => r.date ?? []));
  const read = on(data.readingLogs);
  const gym = on(data.gymSessions.filter((s) => s.completed));
  const runs = on(data.runs.filter((r) => r.completed));

  const tasks = new Map<DateStr, number>();
  const touched = new Map<DateStr, Set<AreaId>>();
  const touch = (date: DateStr | null, area: AreaId | null) => {
    if (date && area) touched.set(date, (touched.get(date) ?? new Set()).add(area));
  };
  const task = (date: DateStr | null, area: AreaId | null) => {
    if (!date) return;
    tasks.set(date, (tasks.get(date) ?? 0) + 1);
    touch(date, area);
  };
  for (const t of data.plannerTasks) if (t.done) task(t.doneDate, areaOf(t, data.goals));
  for (const t of data.studyTasks) if (t.status === "done") task(t.date, "academics");
  for (const t of data.researchTasks) if (t.done) task(t.dueDate, "career");
  for (const s of data.learningSessions) touch(s.date, data.learningItems.find((i) => i.id === s.learningItemId)?.track === "finance" ? "finance" : "career");
  for (const o of data.opportunities) touch(o.appliedDate, "career");
  for (const m of data.researchMeetings) touch(m.date, "career");
  for (const a of data.assessments) if (a.score !== null) touch(a.date ?? a.dueDate, "academics");
  for (const d of data.dentalAppointments) if (d.completed) touch(d.date, "personal");
  for (const g of data.goals) for (const m of g.milestones) if (m.done) touch(m.doneDate, g.area);

  const checksFor = (date: DateStr, log: DailyLog | undefined): Check[] => [
    ...(log
      ? [
          ...PRAYERS.map((p) => ({ area: "deen" as const, done: log.prayers[p].status === null ? null : log.prayers[p].status !== "missed" })),
          ...daily.map((h) => ({ area: HABIT_AREA[h.id] ?? "personal", done: h.pick(log) })),
        ]
      : []),
    // These are weekly or occasional, so a day without them is simply blank.
    ...(read.has(date) ? [{ area: "mental" as const, done: true }] : []),
    ...(gym.has(date) ? [{ area: "health" as const, done: true }] : []),
    ...(runs.has(date) ? [{ area: "health" as const, done: true }] : []),
  ];

  const days = new Map<DateStr, DayActivity>();
  for (const date of elapsed) {
    const checks = checksFor(date, logs.get(date));
    const done = checks.filter((c) => c.done);
    days.set(date, {
      checks,
      checkIns: done.length,
      recorded: checks.filter((c) => c.done !== null).length,
      tasks: tasks.get(date) ?? 0,
      areas: new Set([...done.map((c) => c.area), ...(touched.get(date) ?? [])]),
    });
  }
  return { days, elapsed };
}

const total = (year: Year, dates: DateStr[], of: (d: DayActivity) => number) => dates.reduce((sum, d) => sum + (year.days.has(d) ? of(year.days.get(d)!) : 0), 0);

/** The numbers under "My 2027 at a glance". Only things that were really recorded. */
export function yearNumbers(year: Year, data: BackupData, logs: Logs, settings: Settings) {
  const inYear = (d: DateStr | null) => Boolean(d && year.days.has(d));
  return {
    tasks: total(year, year.elapsed, (d) => d.tasks),
    checkIns: total(year, year.elapsed, (d) => d.checkIns),
    daysShownUp: year.elapsed.filter((d) => logs.has(d) || year.days.get(d)!.areas.size || year.days.get(d)!.tasks).length,
    books: data.books.filter((b) => b.status === "completed" && inYear(b.completedDate)).length,
    courses: data.learningItems.filter((i) => i.status === "completed" && inYear(i.completedDate)).length,
    applied: data.opportunities.filter((o) => inYear(o.appliedDate)).length,
    milestones: data.researchTasks.filter((t) => t.done && t.kind !== "task" && inYear(t.dueDate)).length,
    streak: bestStreak(year, logs, settings),
  };
}

export type Streak = { days: number; label: string };

/** The longest run still going today. Today may be unrecorded without ending it. */
export function bestStreak(year: Year, logs: Logs, settings: Settings): Streak {
  const list: { label: string; pick: Pick }[] = [
    { label: "All five prayers", pick: (l) => PRAYERS.every((p) => ["onTime", "late"].includes(l.prayers[p].status ?? "")) || null },
    { label: "Fajr on time", pick: (l) => (l.prayers.fajr.status === null ? null : l.prayers.fajr.status === "onTime") },
    ...habits(settings),
  ];
  const today = year.elapsed.at(-1);
  let best: Streak = { days: 0, label: "" };
  if (!today) return best;
  for (const { label, pick } of list) {
    const value = (d: DateStr) => { const log = logs.get(d); return log ? pick(log) : null; };
    let day = value(today) === null ? addDays(today, -1) : today;
    let days = 0;
    while (value(day) === true) { days++; day = addDays(day, -1); }
    if (days > best.days) best = { days, label };
  }
  return best;
}

/** Share of recorded habits that were done, per day. Days without entries are null. */
export const consistency = (year: Year, dates: DateStr[]) =>
  dates.map((date) => {
    const day = year.days.get(date);
    return { date, done: day?.checkIns ?? 0, recorded: day?.recorded ?? 0, rate: day?.recorded ? day.checkIns / day.recorded : null };
  });

export const tasksOn = (year: Year, date: DateStr) => year.days.get(date)?.tasks ?? 0;

/** Days on which each area had something done. Counting days stops five prayers outweighing one study session. */
export const balance = (year: Year) =>
  AREA_IDS.map((area) => ({ area, days: year.elapsed.filter((d) => year.days.get(d)!.areas.has(area)).length }));

export type WeekBlock = {
  number: number; start: DateStr; end: DateStr; dates: DateStr[];
  state: "past" | "current" | "future";
  tasks: number; checkIns: number; recorded: number;
  /** 0 is nothing recorded; 4 is the fullest. */
  level: 0 | 1 | 2 | 3 | 4;
};

/** At most 52 blocks that cover every day: the few days before the first full week, or after the last, join their neighbour. */
export function weekBlocks(year: Year, trackerYear: number, weekStart: number, today: DateStr): WeekBlock[] {
  const [first, last] = [`${trackerYear}-01-01`, `${trackerYear}-12-31`];
  const chunks: DateStr[][] = [];
  for (let start = startOfWeek(first, weekStart); start <= last; start = addDays(start, 7)) {
    chunks.push(dateRange(start < first ? first : start, addDays(start, 6) > last ? last : addDays(start, 6)));
  }
  while (chunks.length > 52) {
    if (chunks[0]!.length <= chunks.at(-1)!.length) chunks.splice(0, 2, [...chunks[0]!, ...chunks[1]!]);
    else chunks.splice(-2, 2, [...chunks.at(-2)!, ...chunks.at(-1)!]);
  }
  return chunks.map((dates, i) => {
    const [start, end] = [dates[0]!, dates.at(-1)!];
    const tasks = total(year, dates, (d) => d.tasks);
    const checkIns = total(year, dates, (d) => d.checkIns);
    const passed = today < start ? 0 : Math.min(dates.length, daysBetween(start, today) + 1);
    const perDay = passed ? (tasks + checkIns) / passed : 0;
    return {
      number: i + 1, start, end, dates, tasks, checkIns,
      recorded: total(year, dates, (d) => d.recorded),
      state: end < today ? "past" : start > today ? "future" : "current",
      level: perDay === 0 ? 0 : perDay < 4 ? 1 : perDay < 8 ? 2 : perDay < 12 ? 3 : 4,
    };
  });
}

