import { beforeEach, describe, expect, it } from "vitest";
import { deleteAllData, parseBackup } from "@/lib/backup";
import { deleteReading, saveReading, updateDay } from "@/lib/daily";
import { addMonths, dateRange, monthDates } from "@/lib/dates";
import { createRecord, db, defaultSettings } from "@/lib/db";
import { DEFAULT_CARDS } from "@/lib/schema";
import {
  booksCompletedIn, countCompleted, dentalStatus, habitSummary, pace, prayerCounts, quranMet, totalsByDate, trend,
  weekDates, withinScreenTarget, type Logs,
} from "@/lib/stats";

beforeEach(deleteAllData);

const allLogs = async (): Promise<Logs> => new Map((await db.dailyLogs.toArray()).map((l) => [l.date, l]));
const pray = (date: string, prayer: "fajr" | "isha", status: "onTime" | "late" | "missed" | null) =>
  updateDay(date, (l) => ({ prayers: { ...l.prayers, [prayer]: { ...l.prayers[prayer], status } } }));

describe("daily log", () => {
  it("keeps every change from rapid taps", async () => {
    await Promise.all([
      pray("2027-03-01", "fajr", "onTime"),
      pray("2027-03-01", "isha", "late"),
      updateDay("2027-03-01", () => ({ creatine: true })),
      updateDay("2027-03-01", (l) => ({ selfCare: { ...l.selfCare, skincare: true } })),
    ]);
    expect(await db.dailyLogs.count()).toBe(1);
    expect(await db.dailyLogs.get("2027-03-01")).toMatchObject({
      prayers: { fajr: { status: "onTime" }, isha: { status: "late" }, asr: { status: null } }, creatine: true, selfCare: { skincare: true },
    });
  });

  it("returns to not recorded when the last entry is cleared", async () => {
    await updateDay("2027-03-01", () => ({ financeLogged: false }));
    expect(await db.dailyLogs.count()).toBe(1);
    await updateDay("2027-03-01", () => ({ financeLogged: null }));
    expect(await db.dailyLogs.count()).toBe(0);
  });

  it("rejects impossible values and keeps the old one", async () => {
    await updateDay("2027-03-01", () => ({ screenMinutes: 45 }));
    await expect(updateDay("2027-03-01", () => ({ screenMinutes: 1441 }))).rejects.toThrow();
    expect((await db.dailyLogs.get("2027-03-01"))?.screenMinutes).toBe(45);
  });
});

describe("summaries", () => {
  it("keeps the four prayer states apart and ignores the future", async () => {
    await pray("2027-03-01", "fajr", "onTime");
    await pray("2027-03-02", "fajr", "late");
    await pray("2027-03-03", "fajr", "missed");
    await pray("2027-03-20", "fajr", "onTime");
    const counts = prayerCounts(await allLogs(), monthDates("2027-03"), "2027-03-10", ["fajr"]);
    expect(counts).toEqual({ onTime: 1, late: 1, missed: 1, unrecorded: 7, total: 10 });
    expect(prayerCounts(new Map(), monthDates("2027-04"), "2027-03-10").total).toBe(0);
  });

  it("never counts empty days as not done", async () => {
    await updateDay("2027-03-01", () => ({ creatine: true }));
    await updateDay("2027-03-02", () => ({ creatine: false }));
    await updateDay("2027-03-03", () => ({ reflection: "x" }));
    expect(habitSummary(await allLogs(), monthDates("2027-03"), "2027-03-05", (l) => l.creatine)).toEqual({
      done: 1, notDone: 1, recorded: 2, unrecorded: 3, rate: 0.5,
    });
    expect(habitSummary(new Map(), monthDates("2027-03"), "2027-03-05", (l) => l.creatine).rate).toBeNull();
  });

  it("judges Quran and screen goals", async () => {
    await updateDay("2027-03-01", () => ({ quranPages: 5, screenMinutes: 60 }));
    const log = (await db.dailyLogs.get("2027-03-01"))!;
    expect(quranMet(log, 1)).toBe(true);
    expect(quranMet(log, 6)).toBe(false);
    expect(quranMet({ ...log, quranPages: null }, 1)).toBeNull();
    expect(quranMet({ ...log, quranPages: null, quranDone: true }, 1)).toBe(true);
    expect([withinScreenTarget(log, 60), withinScreenTarget(log, 59), withinScreenTarget(log, null)]).toEqual([true, false, null]);
  });

  it("counts completed runs in the configured week", () => {
    const run = (date: string, completed = true) => ({ date, completed });
    // Monday 1 March to Sunday 7 March 2027.
    const runs = [run("2027-02-28"), run("2027-03-01"), run("2027-03-07"), run("2027-03-05", false), run("2027-03-08")];
    expect(countCompleted(runs, weekDates("2027-03-03", 1))).toBe(2);
    expect(countCompleted(runs, weekDates("2027-03-03", 0))).toBe(2);
    expect(weekDates("2027-03-03", 0)[0]).toBe("2027-02-28");
  });

  it("calculates pace only from usable numbers", () => {
    expect(pace(5, 27.5)).toBe("5:30 /km");
    expect(pace(3, 17.999)).toBe("6:00 /km");
    expect([pace(0, 20), pace(5, null), pace(null, 20), pace(5, 0)]).toEqual([null, null, null, null]);
  });

  it("builds trends without turning gaps into zeros", () => {
    const values = totalsByDate(
      [{ date: "2027-01-01", n: 10 }, { date: "2027-01-01", n: 5 }, { date: "2027-01-03", n: 25 }, { date: "2027-01-04", n: null }],
      (r) => r.n,
    );
    const options = { month: "2027-01", year: 2027, anchor: "2027-01-10", weekStart: 1 };
    expect(trend(values, "day", "sum", options).slice(0, 4).map((p) => p.value)).toEqual([15, null, 25, null]);
    const months = trend(values, "month", "average", options);
    expect([months.length, months[0]!.value, months[1]!.value]).toEqual([12, 20, null]);
    expect(trend(values, "week", "sum", options).map((p) => [p.key, p.value])).toEqual([["2026-12-28", 40], ["2027-01-04", null]]);
  });

  it("works out the next dental cleaning", async () => {
    expect(dentalStatus([], 3, "2027-03-01")).toEqual({ last: null, next: null, due: null, daysToDue: null });
    const done = await createRecord("dentalAppointments", { date: "2026-11-30", completed: true });
    const planned = await createRecord("dentalAppointments", { date: "2027-03-09" });
    const missedPlan = await createRecord("dentalAppointments", { date: "2027-02-01" });
    expect(dentalStatus([planned, done, missedPlan], 3, "2027-03-01")).toMatchObject({
      last: { id: done.id }, next: { id: planned.id }, due: "2027-02-28", daysToDue: -1,
    });
    expect(addMonths("2027-12-31", 2)).toBe("2028-02-29");
    expect(dateRange("2027-01-02", "2027-01-01")).toEqual([]);
  });
});

describe("reading", () => {
  const entry = (bookId: string | null, pages: number | null) => ({ bookId, date: "2027-03-01", pages, minutes: null, notes: "" });

  it("moves the current page when entries are added, edited, moved and deleted", async () => {
    const a = await createRecord("books", { title: "A", totalPages: 100, currentPage: 10, status: "reading" });
    const b = await createRecord("books", { title: "B" });
    const page = async (id: string) => (await db.books.get(id))!.currentPage;
    await saveReading(null, entry(a.id, 20));
    const log = (await db.readingLogs.toArray())[0]!;
    expect(await page(a.id)).toBe(30);
    await saveReading(log.id, entry(a.id, 15));
    expect(await page(a.id)).toBe(25);
    await saveReading(log.id, entry(b.id, 15));
    expect([await page(a.id), await page(b.id)]).toEqual([10, 15]);
    await deleteReading(log.id);
    expect(await page(b.id)).toBe(0);
  });

  it("never completes a book by itself", async () => {
    const book = await createRecord("books", { title: "A", totalPages: 50, status: "reading" });
    await saveReading(null, entry(book.id, 80));
    const after = (await db.books.get(book.id))!;
    expect([after.currentPage, after.status, after.completedDate]).toEqual([50, "reading", null]);
    expect(booksCompletedIn([after], "2027-03")).toBe(0);
    expect(booksCompletedIn([{ ...after, status: "completed", completedDate: "2027-03-31" }], "2027-03")).toBe(1);
  });
});

it("upgrades a version 1 backup", () => {
  const tables = Object.fromEntries(db.tables.filter((t) => t.name !== "meta").map((t) => [t.name, [] as unknown[]]));
  const { cards: _cards, ...oldSettings } = defaultSettings;
  tables.settings = [oldSettings];
  const result = parseBackup(JSON.stringify({ format: "tracker-2027-backup", schemaVersion: 1, exportedAt: "2026-12-22T10:00:00.000Z", data: tables }));
  expect(result.ok && result.backup.data.settings[0]?.cards).toEqual(DEFAULT_CARDS);
});
