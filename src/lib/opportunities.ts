import { addDays, daysInMonth, relativeDay, startOfWeek, type DateStr } from "./dates";
import type { Rec } from "./schema";

export type Opportunity = Rec<"opportunities">;

export const OPPORTUNITY_TYPES: Record<Opportunity["type"], string> = {
  fellowship: "Fellowship", internship: "Internship", competition: "Competition or hackathon", scholarship: "Scholarship",
  research: "Research program", training: "Training program", conference: "Conference", exchange: "Exchange program", other: "Other",
};
export const OPPORTUNITY_STATUS: Record<Opportunity["status"], string> = {
  notApplied: "Not applied", preparing: "Preparing", applied: "Applied", interview: "Interview", accepted: "Accepted",
  rejected: "Rejected", waitlisted: "Waitlisted", withdrawn: "Withdrawn", closed: "Closed",
};

export const VIEWS = {
  all: "All opportunities", upcoming: "Upcoming deadlines", week: "Due this week", month: "Due this month",
  preparing: "Preparing", applied: "Applied", accepted: "Accepted", rejected: "Rejected", archived: "Archived",
} as const;
export type View = keyof typeof VIEWS;
export const SORTS = { deadline: "Nearest deadline", recent: "Recently added", priority: "Priority" } as const;
export type Sort = keyof typeof SORTS;

export type Filters = {
  view: View; sort: Sort; search: string;
  type: Opportunity["type"] | ""; status: Opportunity["status"] | ""; priority: "low" | "medium" | "high" | "";
};

/** Still open for the user to act on. */
const awaiting = (o: Opportunity) => !o.archived && (o.status === "notApplied" || o.status === "preparing");

export const upcomingDeadlines = (all: Opportunity[], today: DateStr, until?: DateStr) =>
  all.filter((o) => awaiting(o) && o.deadline && o.deadline >= today && (!until || o.deadline <= until))
    .sort((a, b) => (a.deadline! < b.deadline! ? -1 : 1));

const RANK = { high: 0, medium: 1, low: 2 };

/** Future dates first, then undated, then dates that have passed. */
function deadlineRank(o: Opportunity, today: DateStr): string {
  if (!o.deadline) return "1";
  return o.deadline >= today ? `0${o.deadline}` : `2${o.deadline}`;
}

export function filterOpportunities(all: Opportunity[], f: Filters, today: DateStr, weekStart: number): Opportunity[] {
  const [y, m] = today.split("-").map(Number) as [number, number];
  const inView: Record<View, () => Opportunity[]> = {
    all: () => all.filter((o) => !o.archived),
    upcoming: () => upcomingDeadlines(all, today),
    week: () => upcomingDeadlines(all, today, addDays(startOfWeek(today, weekStart), 6)),
    month: () => upcomingDeadlines(all, today, `${today.slice(0, 7)}-${daysInMonth(y, m)}`),
    preparing: () => all.filter((o) => !o.archived && o.status === "preparing"),
    applied: () => all.filter((o) => !o.archived && o.appliedDate !== null),
    accepted: () => all.filter((o) => !o.archived && o.status === "accepted"),
    rejected: () => all.filter((o) => !o.archived && o.status === "rejected"),
    archived: () => all.filter((o) => o.archived),
  };
  const words = f.search.trim().toLowerCase();
  const compare: Record<Sort, (a: Opportunity, b: Opportunity) => number> = {
    deadline: (a, b) => deadlineRank(a, today).localeCompare(deadlineRank(b, today)) || a.name.localeCompare(b.name),
    recent: (a, b) => b.createdAt.localeCompare(a.createdAt),
    priority: (a, b) => (a.priority ? RANK[a.priority] : 3) - (b.priority ? RANK[b.priority] : 3) || deadlineRank(a, today).localeCompare(deadlineRank(b, today)),
  };
  return inView[f.view]()
    .filter((o) => (!f.type || o.type === f.type) && (!f.status || o.status === f.status) && (!f.priority || o.priority === f.priority))
    .filter((o) => !words || `${o.name} ${o.organization} ${o.description} ${o.notes}`.toLowerCase().includes(words))
    .sort(compare[f.sort]);
}

export function deadlineText(o: Opportunity, today: DateStr): string {
  if (!o.deadline) return o.deadlineKind === "rolling" ? "Rolling deadline" : "No known deadline";
  if (o.deadline === today) return "Due today";
  return o.deadline > today ? `Due ${relativeDay(today, o.deadline)}` : `Deadline passed ${relativeDay(today, o.deadline)}`;
}

/** Ticking Applied records today. Later outcomes are left alone; they are the user's to set. */
export function setApplied(o: Opportunity, applied: boolean, today: DateStr): Partial<Opportunity> {
  if (applied) return { appliedDate: today, status: awaiting({ ...o, archived: false }) ? "applied" : o.status };
  return { appliedDate: null, status: o.status === "applied" ? "notApplied" : o.status };
}
