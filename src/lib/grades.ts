import type { Rec, Settings } from "./schema";

type Course = Rec<"courses">;
type Assessment = Rec<"assessments">;

export type CourseGrade = {
  /** Average of the scored components, or null until the weights are complete. */
  percent: number | null;
  /** How much of the course weight has a score. */
  covered: number;
  totalWeight: number;
  components: { id: string; name: string; weight: number; percent: number | null }[];
  /** Plain statements about what still stops, or limits, the calculation. */
  missing: string[];
};

const sum = (values: number[]) => values.reduce((a, b) => a + b, 0);
const round = (n: number) => Math.round(n * 100) / 100;

/** Uses only entered weights and scores. It never predicts a letter or a final result. */
export function courseGrade(course: Course, all: Assessment[]): CourseGrade {
  const scored = all.filter((a) => a.courseId === course.id && a.score !== null && a.maxScore);
  const components = course.components.map((c) => {
    const mine = scored.filter((a) => a.componentId === c.id);
    const percent = !mine.length ? null
      : c.combine === "equal" ? (sum(mine.map((a) => a.score! / a.maxScore!)) / mine.length) * 100
      : (sum(mine.map((a) => a.score!)) / sum(mine.map((a) => a.maxScore!))) * 100;
    return { id: c.id, name: c.name, weight: c.weight, percent };
  });
  const totalWeight = round(sum(components.map((c) => c.weight)));
  const counted = components.filter((c) => c.percent !== null && c.weight > 0);
  const covered = round(sum(counted.map((c) => c.weight)));
  const complete = Math.abs(totalWeight - 100) < 0.05;

  const missing: string[] = [];
  if (!components.length) missing.push("Add the grade components and weights from your syllabus.");
  else if (!complete) missing.push(`Weights add up to ${totalWeight}%. They need to total 100%.`);
  const empty = components.filter((c) => c.percent === null);
  if (complete && empty.length) missing.push(`No scores yet for ${empty.map((c) => c.name).join(", ")}.`);
  const loose = scored.filter((a) => !components.some((c) => c.id === a.componentId)).length;
  if (loose) missing.push(`${loose} scored ${loose === 1 ? "assessment has" : "assessments have"} no component, so ${loose === 1 ? "it isn't" : "they aren't"} counted.`);

  return {
    percent: complete && covered ? sum(counted.map((c) => c.weight * c.percent!)) / covered : null,
    covered, totalWeight, components, missing,
  };
}

export type GpaEstimate = { gpa: number | null; credits: number; problems: string[] };

const pointsFor = (scale: Settings["gradeScale"], letter: string) =>
  scale.find((row) => row.letter.trim().toUpperCase() === letter.trim().toUpperCase())?.points ?? null;

/** Weighted by credits, using only the user's own grade scale and the official GPA they entered. */
export function estimateGpa(courses: Course[], settings: Settings, includeOfficial = true): GpaEstimate {
  const { officialGpa, officialCredits } = settings.academic;
  const problems: string[] = [];
  let points = 0;
  let credits = 0;
  if (includeOfficial && officialGpa !== null && officialCredits) {
    points += officialGpa * officialCredits;
    credits += officialCredits;
  } else if (includeOfficial && officialGpa !== null) problems.push("Add the credits your official GPA covers.");

  const graded = courses.filter((c) => c.finalGrade.trim() && !(includeOfficial && c.inOfficialGpa));
  if (graded.length && !settings.gradeScale.length) problems.push("Add AUC's official grade points in Settings.");
  for (const course of graded) {
    const value = pointsFor(settings.gradeScale, course.finalGrade);
    if (!settings.gradeScale.length) continue;
    if (value === null) problems.push(`${course.name}: "${course.finalGrade}" isn't in your grade points.`);
    else if (!course.credits) problems.push(`${course.name}: add its credit hours.`);
    else {
      points += value * course.credits;
      credits += course.credits;
    }
  }
  return { gpa: credits ? points / credits : null, credits, problems };
}

const SEASONS = ["winter", "spring", "summer", "fall"];

/** "Spring 2027" before "Fall 2027". Terms without a year come last. */
export function termOrder(term: string): string {
  const year = term.match(/\d{4}/)?.[0] ?? "9999";
  const lower = term.toLowerCase().replace("autumn", "fall");
  const season = SEASONS.findIndex((s) => lower.includes(s));
  return `${year}-${season === -1 ? 9 : season}-${lower}`;
}

export function byTerm(courses: Course[]): { term: string; courses: Course[] }[] {
  const groups = new Map<string, Course[]>();
  for (const course of courses) {
    const term = course.term.trim() || "No semester set";
    groups.set(term, [...(groups.get(term) ?? []), course]);
  }
  return [...groups].map(([term, list]) => ({ term, courses: list })).sort((a, b) => (termOrder(a.term) < termOrder(b.term) ? -1 : 1));
}
