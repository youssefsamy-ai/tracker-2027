import type { BackupData } from "./backup";
import { localDate } from "./dates";
import { DEFAULT_SELF_CARE, PRAYERS, schemas, type TableName } from "./schema";

export type CsvTable = Exclude<TableName, "settings">;
type Cell = string | number | null;
type Row = Record<string, unknown>;

/** Fields that hold one of the app's own fixed values, such as "notApplied". */
const FIXED = ["kind", "type", "format", "track", "priority", "deadlineKind", "status", "area", "part", "mood"];
const REFS: Record<string, { table: CsvTable; name: string; label: string }> = {
  courseId: { table: "courses", name: "name", label: "Course" },
  learningItemId: { table: "learningItems", name: "title", label: "Resource" },
  opportunityId: { table: "opportunities", name: "name", label: "Opportunity" },
  projectId: { table: "researchProjects", name: "title", label: "Project" },
  bookId: { table: "books", name: "title", label: "Book" },
  goalId: { table: "goals", name: "title", label: "Goal" },
};

/** "notApplied" becomes "Not applied". */
const words = (key: string) => {
  const spaced = key.replace(/([A-Z])/g, (c) => ` ${c.toLowerCase()}`);
  return spaced[0]!.toUpperCase() + spaced.slice(1);
};

function cell(value: unknown): Cell {
  if (value === null || value === undefined) return null;
  if (typeof value === "boolean") return value ? "Yes" : "No";
  if (typeof value === "number") return value;
  if (Array.isArray(value)) return value.map((v) => cell(v)).join("; ");
  if (typeof value === "object") {
    return Object.entries(value).filter(([k, v]) => k !== "id" && v !== null && v !== "").map(([k, v], i) => (i ? `${k} ${v}` : String(v))).join(", ");
  }
  return String(value);
}

/** Column name and value for each field, with linked records shown by name. */
function columns(table: CsvTable, data: BackupData): [string, (row: Row) => Cell][] {
  const out: [string, (row: Row) => Cell][] = [];
  for (const key of Object.keys(schemas[table].shape)) {
    const target = REFS[key];
    if (key === "id" || key === "updatedAt") continue;
    if (key === "createdAt") out.push(["Added", (r) => localDate(new Date(String(r[key])))]);
    else if (target) out.push([target.label, (r) => cell((data[target.table] as Row[]).find((x) => x.id === r[key])?.[target.name])]);
    else if (key === "componentId") out.push(["Component", (r) => cell(data.courses.find((c) => c.id === r.courseId)?.components.find((c) => c.id === r[key])?.name)]);
    else if (key === "prayers") {
      for (const p of PRAYERS) {
        const of = (r: Row) => (r.prayers as Record<string, { status: string | null; note: string }>)[p]!;
        out.push([words(p), (r) => { const { status } = of(r); return status && words(status); }], [`${words(p)} note`, (r) => of(r).note]);
      }
    } else if (key === "selfCare") {
      for (const step of data.settings[0]?.selfCareSteps ?? DEFAULT_SELF_CARE) out.push([step.label, (r) => cell((r.selfCare as Record<string, boolean>)[step.id])]);
    } else if (FIXED.includes(key) && table !== "applications") out.push([words(key), (r) => (r[key] ? words(String(r[key])) : null)]);
    else out.push([words(key), (r) => cell(r[key])]);
  }
  if (table === "learningItems") {
    out.push(["Actual hours", (r) => data.learningSessions.filter((s) => s.learningItemId === r.id).reduce((n, s) => n + s.minutes, 0) / 60]);
  }
  return [...out.filter(([label]) => label !== "Added"), ...out.filter(([label]) => label === "Added")];
}

function encode(value: Cell): string {
  if (value === null) return "";
  if (typeof value === "number") return String(value);
  // Spreadsheets run text that starts like a formula, so pasted text gets a leading apostrophe.
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return /[",\r\n]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe;
}

/** Starts with a marker that lets Excel read Arabic and accented text correctly. */
export function toCsv(table: CsvTable, data: BackupData): string {
  const cols = columns(table, data);
  const rows = [...(data[table] as Row[])].sort((a, b) => String(a.date ?? a.createdAt).localeCompare(String(b.date ?? b.createdAt)));
  return `\uFEFF${[cols.map(([label]) => encode(label)), ...rows.map((r) => cols.map(([, get]) => encode(get(r))))].map((r) => r.join(",")).join("\r\n")}\r\n`;
}
