import Dexie, { type Table } from "dexie";
import { DEFAULT_CARDS, schemas, settingsSchema, type Rec, type Settings, type TableName } from "./schema";

/** Facts about this browser only. Never exported. */
type Meta = { key: string; value: unknown };

type TrackerDB = Dexie & { [T in TableName]: Table<Rec<T>, string> } & { meta: Table<Meta, string> };

// The name is specific because every GitHub Pages site under one account shares browser storage.
export const db = new Dexie("tracker-2027-personal") as TrackerDB;

db.version(1).stores({
  settings: "id",
  dailyLogs: "id, &date",
  courses: "id",
  assessments: "id, courseId, dueDate",
  studyTasks: "id, courseId, date",
  learningItems: "id, track",
  learningSessions: "id, learningItemId, date",
  opportunities: "id, deadline",
  applications: "id, opportunityId",
  experiences: "id, opportunityId",
  researchProjects: "id",
  researchMeetings: "id, projectId, date",
  researchTasks: "id, projectId, dueDate",
  books: "id",
  readingLogs: "id, bookId, date",
  gymSessions: "id, date",
  runs: "id, date",
  dentalAppointments: "id, date",
  calendarEvents: "id, date",
  meta: "key",
});

// Version 2 adds the Overview card layout. An older undo snapshot no longer fits, so it goes.
db.version(2).upgrade(async (tx) => {
  await tx.table("settings").toCollection().modify((s: Partial<Settings>) => {
    s.cards ??= DEFAULT_CARDS;
  });
  await tx.table("meta").delete("undoImport");
});

// Version 3 adds academic details and three Overview cards, which lead because they carry deadlines.
db.version(3).upgrade(async (tx) => {
  await tx.table("settings").toCollection().modify((s: Partial<Settings>) => {
    s.academic ??= defaultSettings.academic;
    const saved = s.cards ?? [];
    s.cards = [...DEFAULT_CARDS.filter((c) => !saved.some((old) => old.id === c.id)), ...saved];
  });
  await tx.table("courses").toCollection().modify((course: Record<string, unknown>) => {
    delete course.isMajorRequirement;
    course.requirement ??= null;
    course.inOfficialGpa ??= false;
  });
  await tx.table("meta").delete("undoImport");
});

// Version 4 records when a learning resource was completed, so reviews can count it. Old ones stay undated.
db.version(4).upgrade(async (tx) => {
  await tx.table("learningItems").toCollection().modify((item: Record<string, unknown>) => {
    item.completedDate ??= null;
  });
  await tx.table("meta").delete("undoImport");
});

// Version 5 adds goals, the day planner, written reviews and affirmations. Nothing existing is removed.
// "Match my device" was the old default theme; the plum theme replaces it and can be changed back in Settings.
db.version(5).stores({ goals: "id", plannerTasks: "id, date, goalId", reviews: "id", affirmations: "id" }).upgrade(async (tx) => {
  await tx.table("settings").toCollection().modify((s: Partial<Settings>) => {
    s.tagline ??= defaultSettings.tagline;
    s.vision ??= defaultSettings.vision;
    if (s.theme === "system") s.theme = "dark";
  });
  await tx.table("dailyLogs").toCollection().modify((log: Record<string, unknown>) => {
    log.energy ??= null;
    log.sleepHours ??= null;
    log.mood ??= null;
    log.journal ??= "";
  });
  await tx.table("meta").delete("undoImport");
});

type Managed = "id" | "createdAt" | "updatedAt";
export type NewRecord<T extends TableName> = Partial<Omit<Rec<T>, Managed>> & { id?: string };

const tableOf = <T extends TableName>(name: T) => db.table<Rec<T>, string>(name);
const validate = <T extends TableName>(name: T, value: unknown) => schemas[name].parse(value) as Rec<T>;

/** Validates and stores a new record. Throws a ZodError when a field is invalid. */
export async function createRecord<T extends TableName>(name: T, input: NewRecord<T>): Promise<Rec<T>> {
  const now = new Date().toISOString();
  const record = validate(name, { ...input, id: input.id ?? crypto.randomUUID(), createdAt: now, updatedAt: now });
  await tableOf(name).add(record);
  return record;
}

export async function updateRecord<T extends TableName>(
  name: T,
  id: string,
  patch: Partial<Omit<Rec<T>, Managed>>,
): Promise<Rec<T>> {
  // Read and write in one transaction so two tabs cannot overwrite each other's fields.
  return db.transaction("rw", tableOf(name), async () => {
    const current = await tableOf(name).get(id);
    if (!current) throw new Error("This record no longer exists.");
    const next = validate(name, { ...current, ...patch, id, updatedAt: new Date().toISOString() });
    await tableOf(name).put(next);
    return next;
  });
}

/** What happens to records that point at a deleted one: they go too, or only lose the link. */
const LINKS: Partial<Record<TableName, { table: TableName; key: string; action: "delete" | "unlink" }[]>> = {
  courses: [
    { table: "assessments", key: "courseId", action: "delete" },
    { table: "studyTasks", key: "courseId", action: "unlink" },
  ],
  learningItems: [{ table: "learningSessions", key: "learningItemId", action: "delete" }],
  opportunities: [
    { table: "learningItems", key: "opportunityId", action: "unlink" },
    { table: "applications", key: "opportunityId", action: "unlink" },
    { table: "experiences", key: "opportunityId", action: "unlink" },
  ],
  researchProjects: [
    { table: "researchMeetings", key: "projectId", action: "delete" },
    { table: "researchTasks", key: "projectId", action: "delete" },
  ],
  books: [{ table: "readingLogs", key: "bookId", action: "unlink" }],
  goals: [{ table: "plannerTasks", key: "goalId", action: "unlink" }],
};

export async function deleteRecord(name: TableName, id: string): Promise<void> {
  const links = LINKS[name] ?? [];
  await db.transaction("rw", [name, ...links.map((l) => l.table)], async () => {
    for (const { table, key, action } of links) {
      const linked = db.table(table).filter((row: Record<string, unknown>) => row[key] === id);
      if (action === "delete") await linked.delete();
      else await linked.modify({ [key]: null, updatedAt: new Date().toISOString() });
    }
    await db.table(name).delete(id);
  });
}

const NEVER = "1970-01-01T00:00:00.000Z";
export const defaultSettings: Settings = settingsSchema.parse({ id: "settings", createdAt: NEVER, updatedAt: NEVER });

/** Defaults are returned, not stored, until something is saved. */
export const getSettings = async (): Promise<Settings> => (await db.settings.get("settings")) ?? defaultSettings;

export async function saveSettings(patch: Partial<Omit<Settings, Managed>>): Promise<Settings> {
  return db.transaction("rw", db.settings, async () => {
    const stored = await db.settings.get("settings");
    const now = new Date().toISOString();
    const next = settingsSchema.parse({ ...(stored ?? { ...defaultSettings, createdAt: now }), ...patch, updatedAt: now });
    await db.settings.put(next);
    return next;
  });
}

export const saveAcademic = (patch: Partial<Settings["academic"]>) =>
  db.transaction("rw", db.settings, async () => saveSettings({ academic: { ...(await getSettings()).academic, ...patch } }));

export async function getMeta<V>(key: string): Promise<V | null> {
  return ((await db.meta.get(key))?.value as V | undefined) ?? null;
}
export const setMeta = (key: string, value: unknown) => db.meta.put({ key, value });
