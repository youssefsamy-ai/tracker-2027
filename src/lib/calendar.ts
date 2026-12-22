import type { BackupData } from "./backup";
import type { DateStr } from "./dates";
import type { Rec, Settings } from "./schema";
import { dentalStatus } from "./stats";

export const KINDS = {
  academics: "Academics", opportunities: "Opportunities", research: "Research",
  fitness: "Physical Health", "self-care": "Dental", today: "My day", personal: "Personal",
} as const;
/** Except for "personal", each kind is also the address of the section that owns the record. */
export type Kind = keyof typeof KINDS;

export type Entry = {
  id: string; kind: Kind; date: DateStr; end: DateStr; title: string; detail: string; done: boolean;
  time: string; event?: Rec<"calendarEvents">;
};

const TASKS: Record<Rec<"studyTasks">["kind"], string> = { task: "Study task", revision: "Revision", deadline: "Deadline", exam: "Exam" };
const RESEARCH: Record<Rec<"researchTasks">["kind"], string> = { task: "Research task", milestone: "Milestone", deliverable: "Deliverable" };

/** Everything with a date, read from the section that owns it. Nothing is stored twice. */
export function calendarEntries(data: BackupData, settings: Settings, today: DateStr): Entry[] {
  const entries: Entry[] = [];
  const add = (kind: Kind, id: string, date: DateStr | null, title: string, detail: string, done = false, more: Partial<Entry> = {}) => {
    if (date) entries.push({ id, kind, date, end: date, title, detail, done, time: "", ...more });
  };
  const course = (id: string | null) => data.courses.find((c) => c.id === id)?.name;
  const label = (what: string, owner?: string) => (owner ? `${what}, ${owner}` : what);

  for (const t of data.studyTasks) add("academics", t.id, t.date, t.title, label(TASKS[t.kind], course(t.courseId)), t.status === "done");
  for (const a of data.assessments) {
    const done = a.score !== null;
    add("academics", `${a.id}-due`, a.dueDate, a.title, label("Submission", course(a.courseId)), done);
    if (a.date !== a.dueDate) add("academics", a.id, a.date, a.title, label("Assessment", course(a.courseId)), done);
  }
  add("academics", "declaration", settings.academic.declarationDeadline, "Major declaration deadline", "Computer Science");

  for (const o of data.opportunities.filter((x) => !x.archived)) {
    add("opportunities", `${o.id}-deadline`, o.deadline, o.name, "Application deadline", o.status !== "notApplied" && o.status !== "preparing");
    o.interviewDates.forEach((date, i) => add("opportunities", `${o.id}-interview-${i}`, date, o.name, "Interview", date < today));
    add("opportunities", `${o.id}-follow-up`, o.followUpDate, o.name, "Follow up");
  }

  const live = new Map(data.researchProjects.filter((p) => !p.archived).map((p) => [p.id, p]));
  for (const m of data.researchMeetings) {
    const project = live.get(m.projectId);
    if (project) add("research", m.id, m.date, project.title, "Meeting", m.date < today);
  }
  for (const t of data.researchTasks) {
    const project = live.get(t.projectId);
    if (project) add("research", t.id, t.dueDate, t.title, label(RESEARCH[t.kind], project.title), t.done);
  }
  for (const p of live.values()) {
    if (p.nextAction && p.status !== "completed" && p.status !== "notProceeding") add("research", `${p.id}-next`, p.nextActionDate, p.nextAction, label("Next action", p.title));
  }

  for (const s of data.gymSessions) add("fitness", s.id, s.date, s.workout || "Gym session", s.completed ? "Gym" : "Gym, planned", s.completed);
  for (const r of data.runs) add("fitness", r.id, r.date, r.distanceKm ? `${r.distanceKm} km run` : "Run", r.completed ? "Run" : "Run, planned", r.completed);

  for (const d of data.dentalAppointments) add("self-care", d.id, d.date, "Dental cleaning", d.completed ? "Done" : "Date you entered", d.completed);
  const { due, next } = dentalStatus(data.dentalAppointments, settings.dentalIntervalMonths, today);
  if (due && !next) add("self-care", "dental-due", due, "Dental cleaning due", "Reminder only, nothing is booked");

  for (const t of data.plannerTasks) add("today", t.id, t.date, t.title, data.goals.find((g) => g.id === t.goalId)?.title ?? "", t.done, { time: t.time });

  for (const e of data.calendarEvents) add("personal", e.id, e.date, e.title, e.notes, false, { end: e.endDate && e.endDate > e.date ? e.endDate : e.date, time: e.time, event: e });

  return entries.sort((a, b) => a.date.localeCompare(b.date) || a.time.localeCompare(b.time) || a.title.localeCompare(b.title));
}

export const entriesOn = (entries: Entry[], date: DateStr) => entries.filter((e) => e.date <= date && date <= e.end);
