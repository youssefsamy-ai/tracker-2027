import type { DateStr } from "./dates";
import type { AreaId, Rec } from "./schema";

export type Goal = Rec<"goals">;

export type GoalProgress = { done: number; total: number; value: number };

/** A goal the user marked complete is complete, whatever its steps say. */
export function goalProgress(goal: Goal): GoalProgress {
  const total = goal.milestones.length;
  const done = goal.milestones.filter((m) => m.done).length;
  return { done, total, value: goal.completedDate ? 1 : total ? done / total : 0 };
}

/** The average of an area's active goals, so a long list of steps doesn't outweigh a short one. null without goals. */
export function areaProgress(goals: Goal[], area: AreaId): number | null {
  const mine = goals.filter((g) => g.area === area && !g.archived);
  return mine.length ? mine.reduce((sum, g) => sum + goalProgress(g).value, 0) / mine.length : null;
}

export const toggleStep = (goal: Goal, stepId: string, today: DateStr): Pick<Goal, "milestones"> => ({
  milestones: goal.milestones.map((m) => (m.id === stepId ? { ...m, done: !m.done, doneDate: m.done ? null : today } : m)),
});
