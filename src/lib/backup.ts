import { z } from "zod";
import { db, getMeta } from "./db";
import { SCHEMA_VERSION, schemas, TABLE_LABELS, TABLES, type Rec, type TableName } from "./schema";

const FORMAT = "tracker-2027-backup";

export type BackupData = { [T in TableName]: Rec<T>[] };
export type Backup = { format: typeof FORMAT; schemaVersion: number; exportedAt: string; data: BackupData };
type AnyRecord = { id: string };

const dataSchema = z.strictObject(
  Object.fromEntries(
    TABLES.map((name) => [
      name,
      z.array(schemas[name] as z.ZodType<AnyRecord>).superRefine((rows, ctx) => {
        const seen = new Set<string>();
        rows.forEach((row, i) => {
          if (seen.has(row.id)) ctx.addIssue({ code: "custom", path: [i, "id"], message: "Duplicate id" });
          seen.add(row.id);
        });
      }),
    ]),
  ),
);

/**
 * Upgrades old backups one version at a time: migrations[1] turns version 1 data into
 * version 2, and so on. Keep every step forever.
 */
const migrations: Record<number, (data: Record<string, unknown>) => Record<string, unknown>> = {
  1: (data) => data, // Only adds settings.cards, which the schema fills with its default.
  2: (data) => ({
    ...data, // settings.academic gets its default. Courses swap one flag for a named requirement.
    courses: Array.isArray(data.courses)
      ? data.courses.map((course: Record<string, unknown>) => {
          const { isMajorRequirement: _old, ...rest } = course;
          return rest;
        })
      : data.courses,
  }),
  3: (data) => data, // Only adds learningItems.completedDate, which defaults to empty.
  // Adds goals, the day planner, written reviews and affirmations.
  4: (data) => ({
    ...data, goals: [], plannerTasks: [], reviews: [], affirmations: [],
    settings: Array.isArray(data.settings)
      ? data.settings.map((s: Record<string, unknown>) => ({ ...s, theme: s.theme === "system" ? "dark" : s.theme }))
      : data.settings,
  }),
};

const allTables = () => TABLES.map((name) => db.table<AnyRecord, string>(name));

/** Must run inside a transaction covering every table. */
async function readAll(): Promise<BackupData> {
  const rows = await Promise.all(allTables().map((table) => table.toArray()));
  return Object.fromEntries(TABLES.map((name, i) => [name, rows[i]])) as BackupData;
}

export async function createBackup(): Promise<Backup> {
  const data = await db.transaction("r", allTables(), readAll);
  return { format: FORMAT, schemaVersion: SCHEMA_VERSION, exportedAt: new Date().toISOString(), data };
}

export type ParseResult = { ok: true; backup: Backup } | { ok: false; errors: string[] };

const envelope = z.object({
  format: z.literal(FORMAT),
  schemaVersion: z.number().int().positive(),
  exportedAt: z.iso.datetime(),
  data: z.record(z.string(), z.unknown()),
});

/** Checks a file without touching stored data. */
export function parseBackup(json: string): ParseResult {
  let raw: unknown;
  try {
    raw = JSON.parse(json);
  } catch {
    return { ok: false, errors: ["This file isn't valid JSON. It may be damaged or incomplete."] };
  }
  const head = envelope.safeParse(raw);
  if (!head.success) return { ok: false, errors: ["This file isn't a backup from this tracker."] };
  if (head.data.schemaVersion > SCHEMA_VERSION) {
    return { ok: false, errors: ["This backup was made by a newer version of the tracker. Reload the app to update it, then try again."] };
  }

  let data = head.data.data;
  for (let v = head.data.schemaVersion; v < SCHEMA_VERSION; v++) {
    const step = migrations[v];
    if (!step) return { ok: false, errors: [`Backups from version ${v} can't be upgraded.`] };
    data = step(data);
  }

  const parsed = dataSchema.safeParse(data);
  if (!parsed.success) {
    const errors = parsed.error.issues.slice(0, 5).map((issue) => {
      const [table, row, ...field] = issue.path;
      const label = TABLE_LABELS[table as TableName] ?? "File";
      const where = typeof row === "number" ? `, record ${row + 1}` : "";
      return `${label}${where}${field.length ? ` (${field.join(".")})` : ""}: ${issue.message}`;
    });
    const more = parsed.error.issues.length - errors.length;
    return { ok: false, errors: more > 0 ? [...errors, `And ${more} more.`] : errors };
  }
  return {
    ok: true,
    backup: { format: FORMAT, schemaVersion: SCHEMA_VERSION, exportedAt: head.data.exportedAt, data: parsed.data as unknown as BackupData },
  };
}

/** Same content regardless of key order. */
function stable(value: unknown): string {
  return JSON.stringify(value, (_key, v: unknown) =>
    v && typeof v === "object" && !Array.isArray(v)
      ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1)))
      : v,
  );
}

export type TablePlan = { table: TableName; current: number; incoming: number; added: number; same: number; conflicts: number };

/** What an import would do, for the user to review first. */
export async function planImport(backup: Backup): Promise<TablePlan[]> {
  const current = (await createBackup()).data;
  return TABLES.map((table) => {
    const mine = new Map((current[table] as AnyRecord[]).map((r) => [r.id, stable(r)]));
    const incoming = backup.data[table] as AnyRecord[];
    const added = incoming.filter((r) => !mine.has(r.id)).length;
    const same = incoming.filter((r) => mine.get(r.id) === stable(r)).length;
    return { table, current: mine.size, incoming: incoming.length, added, same, conflicts: incoming.length - added - same };
  });
}

export type ImportMode = "merge-keep-mine" | "merge-use-backup" | "replace";

const UNDO_KEY = "undoImport";
export type UndoSnapshot = { savedAt: string; data: BackupData };
export const getUndoSnapshot = () => getMeta<UndoSnapshot>(UNDO_KEY);

/** All-or-nothing: if any write fails, every table is left exactly as it was. */
export async function applyImport(backup: Backup, mode: ImportMode): Promise<void> {
  await db.transaction("rw", [...allTables(), db.meta], async () => {
    const before = await readAll();
    await db.meta.put({ key: UNDO_KEY, value: { savedAt: new Date().toISOString(), data: before } satisfies UndoSnapshot });
    for (const name of TABLES) {
      const table = db.table<AnyRecord, string>(name);
      const incoming = backup.data[name] as AnyRecord[];
      if (mode === "replace") await table.clear();
      if (mode === "merge-keep-mine") {
        const mine = new Set((before[name] as AnyRecord[]).map((r) => r.id));
        await table.bulkAdd(incoming.filter((r) => !mine.has(r.id)));
      } else {
        await table.bulkPut(incoming);
      }
    }
  });
}

/** Puts everything back to the moment before the last import. */
export async function undoImport(): Promise<void> {
  await db.transaction("rw", [...allTables(), db.meta], async () => {
    const snapshot = await getUndoSnapshot();
    if (!snapshot) throw new Error("There is no import to undo.");
    for (const name of TABLES) {
      const table = db.table<AnyRecord, string>(name);
      await table.clear();
      await table.bulkAdd(snapshot.data[name] as AnyRecord[]);
    }
    await db.meta.delete(UNDO_KEY);
  });
}

export async function deleteAllData(): Promise<void> {
  await db.transaction("rw", [...allTables(), db.meta], async () => {
    await Promise.all([...allTables().map((t) => t.clear()), db.meta.clear()]);
  });
}
