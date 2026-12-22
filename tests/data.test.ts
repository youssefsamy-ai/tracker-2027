import { beforeEach, describe, expect, it } from "vitest";
import { applyImport, createBackup, deleteAllData, getUndoSnapshot, parseBackup, planImport, undoImport, type Backup } from "@/lib/backup";
import { createRecord, db, deleteRecord, getSettings, saveSettings, updateRecord, type NewRecord } from "@/lib/db";
import { schemas, TABLES, type TableName } from "@/lib/schema";

/** The least each table needs. Obviously artificial; used only by tests. */
const minimal: { [T in Exclude<TableName, "settings">]: NewRecord<T> } = {
  dailyLogs: { id: "2027-01-01", date: "2027-01-01" },
  courses: { name: "Test" },
  assessments: { courseId: "c", title: "Test" },
  studyTasks: { title: "Test" },
  learningItems: { title: "Test" },
  learningSessions: { learningItemId: "l", date: "2027-01-01", minutes: 30 },
  opportunities: { name: "Test" },
  applications: { organization: "Test" },
  experiences: { title: "Test" },
  researchProjects: { title: "Test" },
  researchMeetings: { projectId: "p", date: "2027-01-01" },
  researchTasks: { projectId: "p", title: "Test" },
  books: { title: "Test" },
  readingLogs: { date: "2027-01-01" },
  gymSessions: { date: "2027-01-01" },
  runs: { date: "2027-01-01" },
  dentalAppointments: { date: "2027-01-01" },
  calendarEvents: { title: "Test", date: "2027-01-01" },
  goals: { title: "Test", area: "deen" },
  plannerTasks: { title: "Test", date: "2027-01-01" },
  reviews: { id: "week-2027-01-04", kind: "week", start: "2027-01-04" },
  affirmations: { text: "Test" },
};

async function fillEveryTable() {
  await saveSettings({ displayName: "Test" });
  for (const [name, input] of Object.entries(minimal)) {
    await createRecord(name as keyof typeof minimal, input as never);
  }
}

function reparse(backup: Backup): Backup {
  const result = parseBackup(JSON.stringify(backup));
  if (!result.ok) throw new Error(result.errors.join("\n"));
  return result.backup;
}

beforeEach(deleteAllData);

describe("records", () => {
  it("has a database table for every schema", () => {
    expect(db.tables.map((t) => t.name).sort()).toEqual([...TABLES, "meta"].sort());
  });

  it("creates, updates and deletes", async () => {
    const book = await createRecord("books", { title: "Test" });
    const updated = await updateRecord("books", book.id, { currentPage: 12 });
    expect(updated).toMatchObject({ id: book.id, title: "Test", currentPage: 12, status: "wantToRead" });
    await deleteRecord("books", book.id);
    expect(await db.books.count()).toBe(0);
    await expect(updateRecord("books", book.id, {})).rejects.toThrow("no longer exists");
  });

  it("rejects missing names, impossible dates and unsafe links", async () => {
    await expect(createRecord("opportunities", { name: "  " })).rejects.toThrow();
    await expect(createRecord("runs", { date: "2027-02-30" })).rejects.toThrow();
    await expect(createRecord("opportunities", { name: "x", url: "javascript:alert(1)" })).rejects.toThrow();
    expect(await db.opportunities.count()).toBe(0);
  });

  it("keeps one log per day, with nothing recorded by default", async () => {
    const log = await createRecord("dailyLogs", minimal.dailyLogs);
    expect(log.prayers.fajr.status).toBeNull();
    expect([log.quranDone, log.taraweeh, log.creatine, log.financeLogged]).toEqual([null, null, null, null]);
    await expect(createRecord("dailyLogs", minimal.dailyLogs)).rejects.toThrow();
    await expect(createRecord("dailyLogs", { date: "2027-01-02" })).rejects.toThrow();
  });
});

describe("settings", () => {
  it("leaves personal decisions unset", async () => {
    const s = await getSettings();
    expect(s).toMatchObject({ screenTimeTarget: null, gymWeeklyTarget: null, ramadanStart: null, ramadanEnd: null, gradeScale: [], runWeeklyTarget: 2, gpaTarget: 4, weekStart: 1 });
    expect(await db.settings.count()).toBe(0);
  });

  it("keeps changes made at the same moment", async () => {
    await Promise.all([saveSettings({ displayName: "Test" }), saveSettings({ gymWeeklyTarget: 3 })]);
    expect(await getSettings()).toMatchObject({ displayName: "Test", gymWeeklyTarget: 3 });
  });

  it("checks Ramadan dates", async () => {
    // Arbitrary dates: these check the rules, not the real calendar.
    await expect(saveSettings({ ramadanStart: "2027-06-01" })).rejects.toThrow("end date");
    await expect(saveSettings({ ramadanStart: "2027-06-10", ramadanEnd: "2027-06-01" })).rejects.toThrow("after");
    await expect(saveSettings({ ramadanStart: "2027-06-01", ramadanEnd: "2027-07-01" })).rejects.toThrow("30 days");
    await expect(saveSettings({ ramadanStart: "2026-06-01", ramadanEnd: "2026-06-30" })).rejects.toThrow("2027");
    await saveSettings({ ramadanStart: "2027-06-01", ramadanEnd: "2027-06-30" });
    expect((await getSettings()).ramadanEnd).toBe("2027-06-30");
  });

  it("rejects duplicate grade letters", async () => {
    await expect(saveSettings({ gradeScale: [{ letter: "A", points: 4 }, { letter: "a", points: 3 }] })).rejects.toThrow("only once");
  });
});

describe("backup", () => {
  it("restores every table exactly", async () => {
    await fillEveryTable();
    const backup = await createBackup();
    for (const table of TABLES) expect(backup.data[table], table).toHaveLength(1);
    await deleteAllData();
    await applyImport(reparse(backup), "replace");
    expect((await createBackup()).data).toEqual(backup.data);
  });

  it("covers every table in the minimal fixture", () => {
    expect([...Object.keys(minimal), "settings"].sort()).toEqual(Object.keys(schemas).sort());
  });

  it("merges without overwriting unless asked", async () => {
    const shared = await createRecord("books", { title: "Original" });
    await createRecord("books", { title: "Only in backup" });
    const backup = reparse(await createBackup());
    await db.books.clear();
    await db.books.add({ ...shared, title: "Edited here" });
    await createRecord("books", { title: "Only here" });

    const plan = (await planImport(backup)).find((p) => p.table === "books");
    expect(plan).toMatchObject({ current: 2, incoming: 2, added: 1, same: 0, conflicts: 1 });

    await applyImport(backup, "merge-keep-mine");
    expect(await db.books.count()).toBe(3);
    expect((await db.books.get(shared.id))?.title).toBe("Edited here");

    await applyImport(backup, "merge-use-backup");
    expect(await db.books.count()).toBe(3);
    expect((await db.books.get(shared.id))?.title).toBe("Original");
  });

  it("undoes an import once", async () => {
    await createRecord("books", { title: "Mine" });
    const before = (await createBackup()).data;
    const empty = structuredClone(await createBackup());
    empty.data.books = [];
    await applyImport(empty, "replace");
    expect(await db.books.count()).toBe(0);
    await undoImport();
    expect((await createBackup()).data).toEqual(before);
    expect(await getUndoSnapshot()).toBeNull();
    await expect(undoImport()).rejects.toThrow("no import to undo");
  });

  it("changes nothing when an import fails halfway", async () => {
    await fillEveryTable();
    const before = (await createBackup()).data;
    const broken = structuredClone(await createBackup());
    // Two logs for one date break the unique index partway through the write.
    broken.data.dailyLogs.push({ ...broken.data.dailyLogs[0]!, id: "other" });
    await expect(applyImport(broken, "replace")).rejects.toThrow();
    expect((await createBackup()).data).toEqual(before);
    expect(await getUndoSnapshot()).toBeNull();
  });

  it("rejects files it can't trust", async () => {
    await fillEveryTable();
    const good = await createBackup();
    const tamper = (edit: (b: Record<string, never> & Backup) => void) => {
      const copy = structuredClone(good) as Record<string, never> & Backup;
      edit(copy);
      const result = parseBackup(JSON.stringify(copy));
      return result.ok ? "accepted" : result.errors.join(" ");
    };
    expect(parseBackup("{oops")).toMatchObject({ ok: false });
    expect(parseBackup("[]")).toMatchObject({ ok: false });
    expect(tamper((b) => { b.schemaVersion = 99; })).toContain("newer version");
    expect(tamper((b) => { b.data.runs[0]!.date = "2027-13-01"; })).toContain("Runs, record 1 (date)");
    expect(tamper((b) => { b.data.books.push(b.data.books[0]!); })).toContain("Duplicate id");
    expect(tamper((b) => { delete (b.data as Partial<Backup["data"]>).books; })).toContain("Books");
    expect(tamper((b) => { Object.assign(b.data.books[0]!, { surprise: 1 }); })).toContain("Books, record 1");
    expect(tamper(() => {})).toBe("accepted");
  });
});
