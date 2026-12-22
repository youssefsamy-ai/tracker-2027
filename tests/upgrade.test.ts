import Dexie from "dexie";
import { expect, it } from "vitest";
import { DEFAULT_CARDS } from "@/lib/schema";

it("upgrades a version 1 database without losing records", async () => {
  // The tables exactly as phase 1 created them.
  const old = new Dexie("tracker-2027-personal");
  old.version(1).stores({
    settings: "id", dailyLogs: "id, &date", courses: "id", assessments: "id, courseId, dueDate", studyTasks: "id, courseId, date",
    learningItems: "id, track", learningSessions: "id, learningItemId, date", opportunities: "id, deadline",
    applications: "id, opportunityId", experiences: "id, opportunityId", researchProjects: "id", researchMeetings: "id, projectId, date",
    researchTasks: "id, projectId, dueDate", books: "id", readingLogs: "id, bookId, date", gymSessions: "id, date", runs: "id, date",
    dentalAppointments: "id, date", calendarEvents: "id, date", meta: "key",
  });
  const { defaultSettings, getSettings, db, getMeta } = await import("@/lib/db");
  const { cards: _cards, academic, tagline: _tagline, vision: _vision, ...phase1 } = { ...defaultSettings, theme: "system", displayName: "Kept", gymWeeklyTarget: 4 };
  const stamps = { createdAt: phase1.createdAt, updatedAt: phase1.updatedAt };
  await old.table("settings").add(phase1);
  await old.table("dailyLogs").add({ id: "2027-01-01", date: "2027-01-01", creatine: true, reflection: "kept", ...stamps });
  await old.table("runs").add({ id: "r", date: "2027-01-01", completed: true, ...stamps });
  await old.table("learningItems").add({ id: "l", title: "x", ...stamps });
  await old.table("meta").bulkAdd([{ key: "lastBackupAt", value: "kept" }, { key: "undoImport", value: {} }]);
  old.close();

  expect(await getSettings()).toMatchObject({ ...phase1, academic, theme: "dark", tagline: "My Year of Growth" });
  // Phase 2 cards keep their place; the phase 3 ones are added.
  expect((await getSettings()).cards.map((c) => c.id).sort()).toEqual(DEFAULT_CARDS.map((c) => c.id).sort());
  expect(db.verno).toBe(5);
  expect(await db.dailyLogs.get("2027-01-01")).toMatchObject({ creatine: true, reflection: "kept", energy: null, sleepHours: null, mood: null, journal: "" });
  expect(await db.goals.count()).toBe(0);
  expect((await db.learningItems.get("l"))?.completedDate).toBeNull();
  expect(await db.runs.count()).toBe(1);
  expect([await getMeta("lastBackupAt"), await getMeta("undoImport")]).toEqual(["kept", null]);
});
