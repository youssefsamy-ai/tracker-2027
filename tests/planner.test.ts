import { beforeEach, describe, expect, it } from "vitest";
import { createBackup, deleteAllData, parseBackup } from "@/lib/backup";
import { calendarEntries } from "@/lib/calendar";
import { updateDay, type DailyLog } from "@/lib/daily";
import { createRecord, db, deleteRecord, getSettings, updateRecord } from "@/lib/db";
import { areaProgress, goalProgress, toggleStep } from "@/lib/goals";
import { carriedOver, setDone, updateReview } from "@/lib/planner";
import { balance, buildYear, consistency, weekBlocks, yearNumbers } from "@/lib/year";

beforeEach(deleteAllData);

const load = async (today: string) => {
  const { data } = await createBackup();
  const settings = await getSettings();
  const logs = new Map<string, DailyLog>(data.dailyLogs.map((l) => [l.date, l]));
  const year = buildYear(data, logs, settings, today);
  return { data, settings, logs, year, numbers: yearNumbers(year, data, logs, settings) };
};
const allPrayed = (l: DailyLog) => ({
  prayers: Object.fromEntries(Object.keys(l.prayers).map((p) => [p, { status: "onTime", note: "" }])) as DailyLog["prayers"],
});

describe("goals", () => {
  it("measures progress and removes only the link when a goal is deleted", async () => {
    const goal = await createRecord("goals", { title: "x", area: "health", milestones: [{ id: "a", title: "a", done: false, doneDate: null }, { id: "b", title: "b", done: false, doneDate: null }] });
    const next = await updateRecord("goals", goal.id, toggleStep(goal, "a", "2027-02-01"));
    expect([next.milestones[0], goalProgress(next)]).toEqual([{ id: "a", title: "a", done: true, doneDate: "2027-02-01" }, { done: 1, total: 2, value: 0.5 }]);
    expect(toggleStep(next, "a", "2027-02-02").milestones[0]).toMatchObject({ done: false, doneDate: null });
    expect([areaProgress([next], "health"), areaProgress([next], "deen"), areaProgress([{ ...next, archived: true }], "health")]).toEqual([0.5, null, null]);
    expect(goalProgress({ ...next, completedDate: "2027-02-01" }).value).toBe(1);
    const task = await createRecord("plannerTasks", { title: "t", date: "2027-02-01", goalId: goal.id });
    await deleteRecord("goals", goal.id);
    expect((await db.plannerTasks.get(task.id))?.goalId).toBeNull();
  });
});

describe("planner", () => {
  it("carries over only unfinished tasks from earlier days", async () => {
    const old = await createRecord("plannerTasks", { title: "old", date: "2027-01-03" });
    await createRecord("plannerTasks", { title: "done", date: "2027-01-02", ...setDone(true, "2027-01-02") });
    await createRecord("plannerTasks", { title: "today", date: "2027-01-04" });
    expect(carriedOver(await db.plannerTasks.toArray(), "2027-01-04").map((t) => t.id)).toEqual([old.id]);
  });

  it("keeps a review only while something is written", async () => {
    await Promise.all([updateReview("week", "2027-01-04", { learned: "a" }), updateReview("week", "2027-01-04", { priorities: ["", "b"] })]);
    expect(await db.reviews.toArray()).toMatchObject([{ id: "week-2027-01-04", learned: "a", priorities: ["", "b"] }]);
    await updateReview("week", "2027-01-04", { learned: "", priorities: ["", ""] });
    expect(await db.reviews.count()).toBe(0);
  });

  it("shows planned tasks on the calendar", async () => {
    await createRecord("plannerTasks", { title: "t", date: "2027-01-05", time: "09:00" });
    const { data, settings } = await load("2027-01-04");
    expect(calendarEntries(data, settings, "2027-01-04")).toMatchObject([{ kind: "today", title: "t", time: "09:00", done: false }]);
  });
});

describe("year at a glance", () => {
  it("is all zeros before anything is recorded", async () => {
    for (const today of ["2026-12-22", "2027-01-04"]) {
      const { numbers, year } = await load(today);
      expect(numbers).toEqual({ tasks: 0, checkIns: 0, daysShownUp: 0, books: 0, courses: 0, applied: 0, milestones: 0, streak: { days: 0, label: "" } });
      expect(balance(year).every((a) => a.days === 0)).toBe(true);
    }
  });

  it("counts what was recorded and nothing else", async () => {
    await updateDay("2027-01-01", allPrayed);
    await updateDay("2027-01-02", (l) => ({ ...allPrayed(l), creatine: false }));
    await updateDay("2027-01-03", (l) => ({ ...allPrayed(l), quranPages: 2 }));
    const goal = await createRecord("goals", { title: "g", area: "career" });
    await createRecord("plannerTasks", { title: "linked", date: "2027-01-01", goalId: goal.id, ...setDone(true, "2027-01-04") });
    await createRecord("plannerTasks", { title: "open", date: "2027-01-04" });
    await createRecord("studyTasks", { title: "s", date: "2027-01-02", status: "done" });
    await createRecord("runs", { date: "2027-01-02", completed: true });
    await createRecord("runs", { date: "2027-01-03" });
    await createRecord("books", { title: "b", status: "completed", completedDate: "2026-12-30" });
    const { numbers, year } = await load("2027-01-04");
    // 15 prayers, one Quran goal, one run. "Not done" is recorded, but is not a check-in.
    expect(numbers).toMatchObject({ tasks: 2, checkIns: 17, daysShownUp: 4, books: 0, streak: { days: 3, label: "All five prayers" } });
    expect(Object.fromEntries(balance(year).map((a) => [a.area, a.days]))).toEqual({ academics: 1, career: 1, deen: 3, health: 1, mental: 0, personal: 0, finance: 0 });
    expect(consistency(year, ["2027-01-02", "2027-01-04"])).toEqual([
      { date: "2027-01-02", done: 6, recorded: 7, rate: 6 / 7 }, { date: "2027-01-04", done: 0, recorded: 0, rate: null },
    ]);
  });

  it("splits any year into at most 52 blocks that cover every day once", async () => {
    const { year } = await load("2027-01-12");
    for (const y of [2026, 2027, 2028]) for (const weekStart of [0, 1, 6]) {
      const dates = weekBlocks(year, y, weekStart, "2027-01-12").flatMap((w) => w.dates);
      expect([dates.length, new Set(dates).size, dates[0], dates.at(-1)]).toEqual([y === 2028 ? 366 : 365, y === 2028 ? 366 : 365, `${y}-01-01`, `${y}-12-31`]);
    }
    const weeks = weekBlocks(year, 2027, 1, "2027-01-12");
    expect(weeks).toHaveLength(52);
    expect([weeks[0], weeks[1], weeks[2]].map((w) => [w!.start, w!.end, w!.state])).toEqual([["2027-01-01", "2027-01-10", "past"], ["2027-01-11", "2027-01-17", "current"], ["2027-01-18", "2027-01-24", "future"]]);
  });
});

it("upgrades a version 4 backup without inventing goals", async () => {
  await updateDay("2027-01-01", () => ({ creatine: true }));
  const backup = JSON.parse(JSON.stringify(await createBackup()));
  backup.schemaVersion = 4;
  for (const t of ["goals", "plannerTasks", "reviews", "affirmations"]) delete backup.data[t];
  for (const k of ["energy", "sleepHours", "mood", "journal"]) delete backup.data.dailyLogs[0][k];
  const result = parseBackup(JSON.stringify(backup));
  expect(result.ok && [result.backup.data.goals, result.backup.data.dailyLogs[0]]).toMatchObject([[], { creatine: true, energy: null, journal: "" }]);
});
