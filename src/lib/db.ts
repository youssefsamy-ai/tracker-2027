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

export const deleteRecord = (name: TableName, id: string) => tableOf(name).delete(id);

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

export async function getMeta<V>(key: string): Promise<V | null> {
  return ((await db.meta.get(key))?.value as V | undefined) ?? null;
}
export const setMeta = (key: string, value: unknown) => db.meta.put({ key, value });
