import type { BackupData } from "./backup";
import { formatDate, startOfWeek, addDays, type DateStr } from "./dates";
import type { DailyLog } from "./daily";
import { OPPORTUNITY_STATUS } from "./opportunities";
import type { Settings } from "./schema";
import { activeSteps, countCompleted, habitSummary, prayerCounts, quranMet, upTo, withinScreenTarget, type Logs, type Pick, type Point } from "./stats";

export type Habit = { id: string; label: string; pick: Pick };

/** The yes-or-no habits, shared by the calendar overlay and the reviews. */
export function habits(settings: Settings): Habit[] {
  return [
    { id: "quran", label: "Quran goal met", pick: (l) => quranMet(l, settings.quranDailyPages) },
    ...(settings.ramadanStart ? [{ id: "taraweeh", label: "Taraweeh", pick: (l: DailyLog) => l.taraweeh }] : []),
    ...(settings.screenTimeTarget !== null ? [{ id: "screen", label: "Within screen-time target", pick: (l: DailyLog) => withinScreenTarget(l, settings.screenTimeTarget) }] : []),
    { id: "creatine", label: "Creatine", pick: (l) => l.creatine },
    { id: "finance", label: "Finances recorded", pick: (l) => l.financeLogged },
    ...activeSteps(settings).map((s) => ({ id: `step-${s.id}`, label: s.label, pick: (l: DailyLog) => l.selfCare[s.id] ?? null })),
  ];
}

/** value is null when the period hasn't started or has nothing to measure. note says what it was measured from. */
export type Result = { value: number | null; note: string };
export type Measure = { id: string; group: string; label: string; unit: string; of: (dates: DateStr[]) => Result };

const sum = (values: (number | null)[]) => values.reduce<number>((a, b) => a + (b ?? 0), 0);
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

/** One definition for every number, so the reviews and the charts can't disagree. */
export function measures(data: BackupData, logs: Logs, settings: Settings, today: DateStr): Measure[] {
  const list: Measure[] = [];
  const add = (group: string, id: string, label: string, unit: string, of: (elapsed: DateStr[], period: DateStr[]) => Result) =>
    list.push({
      group, id, label, unit,
      of: (dates) => {
        const elapsed = upTo(dates, today);
        return elapsed.length ? of(elapsed, dates) : { value: null, note: "Hasn't started" };
      },
    });
  const within = <T extends { date: DateStr }>(rows: T[], dates: DateStr[]) => rows.filter((r) => r.date >= dates[0]! && r.date <= dates.at(-1)!);
  const count = (days: (string | null)[], dates: DateStr[]) => days.filter((d) => d && d >= dates[0]! && d <= dates.at(-1)!).length;

  add("My days", "tasks", "Planned tasks completed", "tasks", (dates) => ({ value: count(data.plannerTasks.filter((t) => t.done).map((t) => t.doneDate), dates), note: "" }));
  const average = (id: string, label: string, unit: string, of: (l: DailyLog) => number | null) =>
    add("My days", id, label, unit, (dates) => {
      const values = logged(dates, of);
      return { value: values.length ? sum(values) / values.length : null, note: `across ${plural(values.length, "recorded day")}` };
    });
  const logged = (dates: DateStr[], of: (l: DailyLog) => number | null) => dates.flatMap((d) => { const l = logs.get(d); return (l && of(l)) ?? []; });
  average("sleep", "Average sleep", "hours", (l) => l.sleepHours);
  average("energy", "Average energy", "out of 10", (l) => l.energy);
  add("Worship", "fajr", "Fajr on time", "days", (dates) => {
    const c = prayerCounts(logs, dates, today, ["fajr"]);
    return { value: c.unrecorded === c.total ? null : c.onTime, note: `${c.total - c.unrecorded} of ${plural(c.total, "day")} recorded` };
  });
  add("Worship", "prayers", "Prayers on time", "prayers", (dates) => {
    const c = prayerCounts(logs, dates, today);
    return { value: c.unrecorded === c.total ? null : c.onTime, note: `${c.total - c.unrecorded} of ${c.total} recorded` };
  });
  for (const h of habits(settings)) {
    const group = h.id === "quran" || h.id === "taraweeh" ? "Worship" : h.id === "screen" ? "Reading and screen time" : "Daily habits";
    add(group, h.id, h.label, "%", (dates) => {
      const s = habitSummary(logs, dates, today, h.pick);
      return { value: s.rate === null ? null : s.rate * 100, note: `${s.done} of ${s.recorded} recorded` };
    });
  }
  add("Worship", "quran-pages", "Quran pages", "pages", (dates) => {
    const pages = logged(dates, (l) => l.quranPages);
    return { value: pages.length ? sum(pages) : null, note: `from ${plural(pages.length, "day")} with a page count` };
  });
  add("Reading and screen time", "screen-average", "Average screen time", "minutes", (dates) => {
    const minutes = logged(dates, (l) => l.screenMinutes);
    return { value: minutes.length ? sum(minutes) / minutes.length : null, note: `across ${plural(minutes.length, "recorded day")}` };
  });
  add("Reading and screen time", "pages", "Pages read", "pages", (dates) => {
    const rows = within(data.readingLogs, dates);
    return { value: sum(rows.map((r) => r.pages)), note: plural(rows.length, "reading entry").replace("entrys", "entries") };
  });
  add("Reading and screen time", "books", "Books completed", "books", (dates) => ({
    value: count(data.books.filter((b) => b.status === "completed").map((b) => b.completedDate), dates),
    note: `target ${settings.booksMonthlyTarget} a month`,
  }));

  /** Finished weeks belong to the period they end in, so a week across two months counts exactly once. */
  const weeksMet = (rows: { date: DateStr; completed: boolean }[], dates: DateStr[], period: DateStr[], target: number | null) => {
    if (!target) return "no weekly target set";
    if (period.length <= 7) return `target ${target} a week`;
    let weeks = 0;
    let met = 0;
    for (let first = startOfWeek(dates[0]!, settings.weekStart); addDays(first, 6) <= dates.at(-1)!; first = addDays(first, 7)) {
      if (addDays(first, 6) >= today) continue;
      weeks++;
      if (countCompleted(rows, [first, addDays(first, 6)]) >= target) met++;
    }
    return weeks ? `target met in ${met} of ${plural(weeks, "finished week")}` : `target ${target} a week`;
  };
  add("Fitness", "runs", "Runs", "runs", (dates, period) => ({ value: countCompleted(data.runs, dates), note: weeksMet(data.runs, dates, period, settings.runWeeklyTarget) }));
  add("Fitness", "distance", "Distance run", "km", (dates) => {
    const rows = within(data.runs, dates).filter((r) => r.completed && r.distanceKm !== null);
    return { value: sum(rows.map((r) => r.distanceKm)), note: `from ${plural(rows.length, "run")} with a distance` };
  });
  add("Fitness", "gym", "Gym sessions", "sessions", (dates, period) => ({ value: countCompleted(data.gymSessions, dates), note: weeksMet(data.gymSessions, dates, period, settings.gymWeeklyTarget) }));

  add("Study and learning", "study", "Study hours", "hours", (dates) => {
    const done = data.studyTasks.filter((t) => t.status === "done" && count([t.date], dates));
    return { value: sum(done.map((t) => t.minutes)) / 60, note: `${plural(done.length, "study item")} done` };
  });
  add("Study and learning", "learning", "Learning hours", "hours", (dates) => {
    const rows = within(data.learningSessions, dates);
    return { value: sum(rows.map((r) => r.minutes)) / 60, note: plural(rows.length, "session") };
  });
  add("Study and learning", "courses", "Courses and resources completed", "resources", (dates) => {
    const undated = data.learningItems.filter((i) => i.status === "completed" && !i.completedDate).length;
    return { value: count(data.learningItems.filter((i) => i.status === "completed").map((i) => i.completedDate), dates), note: undated ? `${undated} more without a completion date` : "" };
  });
  add("Opportunities and research", "applied", "Opportunities applied for", "applications", (dates) => ({ value: count(data.opportunities.map((o) => o.appliedDate), dates), note: "" }));
  add("Opportunities and research", "meetings", "Research meetings", "meetings", (dates) => ({ value: within(data.researchMeetings, dates).length, note: "" }));
  add("Opportunities and research", "milestones", "Research milestones done", "milestones", (dates) => {
    const due = data.researchTasks.filter((t) => t.kind !== "task" && count([t.dueDate], dates));
    return { value: due.filter((t) => t.done).length, note: `of ${due.length} with a target date in this period` };
  });
  return list;
}

/** Chart points for one measure, one per period. */
export const measurePoints = (measure: Measure, periods: { key: string; label: string; title: string; dates: DateStr[] }[]): Point[] =>
  periods.map(({ dates, ...p }) => {
    const { value, note } = measure.of(dates);
    return { ...p, value, note };
  });

/** Named things finished in the period, earliest first, so a review isn't only numbers. */
export function finished(data: BackupData, dates: DateStr[]): { label: string; items: string[] }[] {
  const course = (id: string) => data.courses.find((c) => c.id === id)?.name;
  const list = <T>(label: string, rows: T[], date: (row: T) => DateStr | null, text: (row: T) => string) => ({
    label,
    items: rows
      .flatMap((row) => { const d = date(row); return d && d >= dates[0]! && d <= dates.at(-1)! ? [{ d, text: text(row) }] : []; })
      .sort((x, y) => x.d.localeCompare(y.d) || x.text.localeCompare(y.text))
      .map((item) => item.text),
  });
  return [
    list("Assessments scored", data.assessments.filter((a) => a.score !== null && a.maxScore), (a) => a.date ?? a.dueDate, (a) => `${course(a.courseId) ? `${course(a.courseId)}: ` : ""}${a.title}, ${a.score}/${a.maxScore}`),
    list("Learning completed", data.learningItems.filter((i) => i.status === "completed"), (i) => i.completedDate, (i) => i.title),
    list("Books completed", data.books.filter((x) => x.status === "completed"), (x) => x.completedDate, (x) => x.title),
    list("Research milestones", data.researchTasks.filter((t) => t.done && t.kind !== "task"), (t) => t.dueDate, (t) => t.title),
    list("Experiences completed", data.experiences.filter((e) => e.status === "completed"), (e) => e.endDate, (e) => e.title),
  ].filter((group) => group.items.length);
}

/** Where the opportunities applied for in this period stand now. */
export function outcomes(data: BackupData, dates: DateStr[]): { applied: number; byStatus: [BackupData["opportunities"][number]["status"], number][] } {
  const rows = data.opportunities.filter((o) => o.appliedDate && o.appliedDate >= dates[0]! && o.appliedDate <= dates.at(-1)!);
  const counts = new Map<BackupData["opportunities"][number]["status"], number>();
  for (const o of rows) counts.set(o.status, (counts.get(o.status) ?? 0) + 1);
  const stages = Object.keys(OPPORTUNITY_STATUS);
  return { applied: rows.length, byStatus: [...counts].sort((a, b) => stages.indexOf(a[0]) - stages.indexOf(b[0])) };
}

export const reflections = (logs: Logs, dates: DateStr[]) =>
  dates.flatMap((date) => { const text = logs.get(date)?.reflection.trim(); return text ? [{ date, text }] : []; });

export const shortDate = (date: DateStr) => formatDate(date, { day: "numeric", month: "short" });

/** "1 run", "3 runs", "80%" */
export function withUnit(value: number, unit: string): string {
  if (unit === "%") return `${Math.round(value)}%`;
  const text = value.toLocaleString("en-GB", { maximumFractionDigits: 1 });
  return `${text} ${text === "1" ? unit.replace(/s$/, "") : unit}`;
}
