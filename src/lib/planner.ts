import type { DateStr } from "./dates";
import { db } from "./db";
import { schemas, type AreaId, type Rec } from "./schema";
import type { Goal } from "./goals";

export type PlannerTask = Rec<"plannerTasks">;
export type Part = PlannerTask["part"];
export const PARTS: Record<Part, string> = { morning: "Morning", afternoon: "Afternoon", evening: "Evening" };

export const partOfHour = (hour: number): Part => (hour < 12 ? "morning" : hour < 17 ? "afternoon" : "evening");

const RANK = { high: 0, medium: 1, low: 2 };
/** Timed tasks first, in order, then by priority. */
export const inPlanOrder = (a: PlannerTask, b: PlannerTask) =>
  (a.time || "99").localeCompare(b.time || "99") || (a.priority ? RANK[a.priority] : 3) - (b.priority ? RANK[b.priority] : 3) || a.createdAt.localeCompare(b.createdAt);

/** Still open from an earlier day. */
export const carriedOver = (tasks: PlannerTask[], today: DateStr) =>
  tasks.filter((t) => !t.done && t.date < today).sort((a, b) => a.date.localeCompare(b.date) || inPlanOrder(a, b));

export const setDone = (done: boolean, today: DateStr) => ({ done, doneDate: done ? today : null });

export const areaOf = (task: PlannerTask, goals: Goal[]): AreaId | null => goals.find((g) => g.id === task.goalId)?.area ?? task.area;

export type Review = Rec<"reviews">;
export type ReviewChange = Partial<Omit<Review, "id" | "kind" | "start" | "createdAt" | "updatedAt">>;

/** Creates the review on first writing, and removes it again once everything is cleared. */
export async function updateReview(kind: Review["kind"], start: DateStr, change: ReviewChange): Promise<void> {
  await db.transaction("rw", db.reviews, async () => {
    const id = `${kind}-${start}`;
    const now = new Date().toISOString();
    const old = (await db.reviews.get(id)) ?? { id, kind, start, createdAt: now };
    const next = schemas.reviews.parse({ ...old, ...change, updatedAt: now });
    const written = [next.achievements, next.struggles, next.learned, next.improve, next.journal, ...next.priorities].some((t) => t.trim());
    if (written) await db.reviews.put(next);
    else await db.reviews.delete(id);
  });
}
