import { beforeEach, describe, expect, it } from "vitest";
import { deleteAllData, parseBackup } from "@/lib/backup";
import { createRecord, db, defaultSettings, deleteRecord, getSettings, saveAcademic, type NewRecord } from "@/lib/db";
import { byTerm, courseGrade, estimateGpa } from "@/lib/grades";
import { deadlineText, filterOpportunities, setApplied, type Filters } from "@/lib/opportunities";
import { relativeDay } from "@/lib/dates";
import { schemas, type Rec, type Settings } from "@/lib/schema";

beforeEach(deleteAllData);

const stamp = "2027-01-01T00:00:00.000Z";
let n = 0;
const course = (input: NewRecord<"courses">): Rec<"courses"> => schemas.courses.parse({ name: "Course", id: `c${n++}`, createdAt: stamp, updatedAt: stamp, ...input });
const score = (courseId: string, componentId: string | null, got: number | null, max: number | null): Rec<"assessments"> =>
  schemas.assessments.parse({ id: `a${n++}`, createdAt: stamp, updatedAt: stamp, title: "x", courseId, componentId, score: got, maxScore: max });
const part = (id: string, weight: number, combine: "points" | "equal" = "points") => ({ id, name: id, weight, combine });

describe("course grade", () => {
  it("stays off until weights total 100%", () => {
    const none = course({});
    expect(courseGrade(none, [])).toMatchObject({ percent: null, missing: ["Add the grade components and weights from your syllabus."] });
    const partial = course({ components: [part("quiz", 40)] });
    const result = courseGrade(partial, [score(partial.id, "quiz", 9, 10)]);
    expect(result.percent).toBeNull();
    expect(result.missing[0]).toBe("Weights add up to 40%. They need to total 100%.");
  });

  it("averages scored components by weight and says what is missing", () => {
    const c = course({ components: [part("quiz", 20), part("midterm", 30), part("final", 50)] });
    const all = [score(c.id, "quiz", 5, 10), score(c.id, "quiz", 90, 90), score(c.id, "midterm", 40, 50), score(c.id, "final", null, 100), score(c.id, null, 1, 1), score("other", "quiz", 0, 10)];
    const result = courseGrade(c, all);
    // quiz 95/100, midterm 80%: (20*95 + 30*80) / 50
    expect(result.percent).toBeCloseTo(86);
    expect(result.covered).toBe(50);
    expect(result.missing).toEqual(["No scores yet for final.", "1 scored assessment has no component, so it isn't counted."]);
    const equal = course({ components: [part("quiz", 100, "equal")] });
    expect(courseGrade(equal, [score(equal.id, "quiz", 5, 10), score(equal.id, "quiz", 90, 90)]).percent).toBeCloseTo(75);
  });

  it("accepts weights with decimals", () => {
    const c = course({ components: [part("a", 33.3), part("b", 33.3), part("c", 33.4)] });
    expect(courseGrade(c, [score(c.id, "a", 1, 2)]).percent).toBeCloseTo(50);
  });
});

describe("GPA estimate", () => {
  // An invented scale: the app ships with none.
  const settings: Settings = { ...defaultSettings, gradeScale: [{ letter: "X", points: 4 }, { letter: "Y", points: 2 }] };

  it("weights by credits and never double-counts the official GPA", () => {
    const a = course({ finalGrade: "x ", credits: 3 });
    const b = course({ finalGrade: "Y", credits: 1 });
    expect(estimateGpa([a, b, course({})], settings)).toEqual({ gpa: 3.5, credits: 4, problems: [] });
    const official = { ...settings, academic: { ...settings.academic, officialGpa: 3, officialCredits: 4 } };
    expect(estimateGpa([a, b], official).gpa).toBeCloseTo(3.25);
    expect(estimateGpa([{ ...a, inOfficialGpa: true }, b], official)).toMatchObject({ gpa: 2.8, credits: 5 });
  });

  it("explains gaps instead of guessing", () => {
    const a = course({ name: "A", finalGrade: "Z", credits: 3 });
    const b = course({ name: "B", finalGrade: "X" });
    expect(estimateGpa([a, b], settings)).toEqual({ gpa: null, credits: 0, problems: ['A: "Z" isn\'t in your grade points.', "B: add its credit hours."] });
    expect(estimateGpa([a], defaultSettings)).toEqual({ gpa: null, credits: 0, problems: ["Add AUC's official grade points in Settings."] });
  });

  it("orders semesters", () => {
    const terms = ["Fall 2027", "", "Spring 2028", "spring 2027", "Summer 2027"].map((term) => course({ term }));
    expect(byTerm(terms).map((t) => t.term)).toEqual(["spring 2027", "Summer 2027", "Fall 2027", "Spring 2028", "No semester set"]);
  });

  it("saves academic details without touching each other", async () => {
    await Promise.all([saveAcademic({ officialGpa: 3 }), saveAcademic({ declarationReviewed: true })]);
    expect((await getSettings()).academic).toMatchObject({ officialGpa: 3, declarationReviewed: true, officialCredits: null });
  });
});

describe("opportunities", () => {
  const make = (input: NewRecord<"opportunities">) =>
    schemas.opportunities.parse({ name: "x", id: `o${n++}`, createdAt: stamp, updatedAt: stamp, deadlineKind: input.deadline ? "date" : "unknown", ...input });
  const base: Filters = { view: "all", sort: "deadline", search: "", type: "", status: "", priority: "" };
  const today = "2027-03-03"; // Wednesday
  const all = [
    make({ name: "passed", deadline: "2027-03-01" }), make({ name: "undated" }), make({ name: "later", deadline: "2027-03-31", priority: "high" }),
    make({ name: "sunday", deadline: "2027-03-07", status: "preparing" }), make({ name: "today", deadline: today, organization: "Lab" }),
    make({ name: "sent", deadline: "2027-03-05", status: "applied", appliedDate: "2027-03-02" }),
    make({ name: "won", status: "accepted", appliedDate: "2027-02-01" }), make({ name: "old", archived: true, deadline: "2027-03-04" }),
  ];
  const names = (f: Partial<Filters>) => filterOpportunities(all, { ...base, ...f }, today, 1).map((o) => o.name);

  it("filters each view", () => {
    expect(names({})).toEqual(["today", "sent", "sunday", "later", "undated", "won", "passed"]);
    expect(names({ view: "upcoming" })).toEqual(["today", "sunday", "later"]);
    expect(names({ view: "week" })).toEqual(["today", "sunday"]);
    expect(names({ view: "month" })).toEqual(["today", "sunday", "later"]);
    expect(names({ view: "applied" })).toEqual(["sent", "won"]);
    expect(names({ view: "archived" })).toEqual(["old"]);
    expect(names({ sort: "priority" })[0]).toBe("later");
    expect(names({ search: "LAB" })).toEqual(["today"]);
    expect(names({ status: "accepted" })).toEqual(["won"]);
  });

  it("describes deadlines neutrally", () => {
    expect(all.slice(0, 5).map((o) => deadlineText(o, today))).toEqual(["Deadline passed 2 days ago", "No known deadline", "Due in 28 days", "Due in 4 days", "Due today"]);
    expect(deadlineText(make({ deadlineKind: "rolling" }), today)).toBe("Rolling deadline");
    expect(relativeDay(today, "2027-03-04")).toBe("in 1 day");
  });

  it("never invents an outcome when Applied is ticked", () => {
    expect(setApplied(make({ status: "preparing" }), true, today)).toEqual({ appliedDate: today, status: "applied" });
    expect(setApplied(make({ status: "accepted" }), true, today)).toEqual({ appliedDate: today, status: "accepted" });
    expect(setApplied(make({ status: "applied", appliedDate: today }), false, today)).toEqual({ appliedDate: null, status: "notApplied" });
    expect(setApplied(make({ status: "rejected", appliedDate: today }), false, today).status).toBe("rejected");
  });
});

it("deletes or unlinks what belonged to a deleted record", async () => {
  const c = await createRecord("courses", { name: "x" });
  const other = await createRecord("assessments", { courseId: "other", title: "keep" });
  await createRecord("assessments", { courseId: c.id, title: "x" });
  const task = await createRecord("studyTasks", { courseId: c.id, title: "x" });
  await deleteRecord("courses", c.id);
  expect((await db.assessments.toArray()).map((a) => a.id)).toEqual([other.id]);
  expect((await db.studyTasks.get(task.id))?.courseId).toBeNull();

  const o = await createRecord("opportunities", { name: "x" });
  const e = await createRecord("experiences", { title: "x", opportunityId: o.id });
  await deleteRecord("opportunities", o.id);
  expect((await db.experiences.get(e.id))?.opportunityId).toBeNull();

  const p = await createRecord("researchProjects", { title: "x" });
  await createRecord("researchMeetings", { projectId: p.id, date: "2027-01-01" });
  await deleteRecord("researchProjects", p.id);
  expect(await db.researchMeetings.count()).toBe(0);
});

it("upgrades a version 2 backup", () => {
  const tables = Object.fromEntries(Object.keys(schemas).map((t) => [t, [] as unknown[]]));
  const { academic: _academic, ...settings } = defaultSettings;
  const { requirement: _r, inOfficialGpa: _g, ...old } = course({ name: "Kept" });
  tables.settings = [settings];
  tables.courses = [{ ...old, isMajorRequirement: true }];
  const result = parseBackup(JSON.stringify({ format: "tracker-2027-backup", schemaVersion: 2, exportedAt: stamp, data: tables }));
  expect(result.ok && result.backup.data.courses[0]).toMatchObject({ name: "Kept", requirement: null, inOfficialGpa: false });
  expect(result.ok && result.backup.data.settings[0]?.academic).toEqual(defaultSettings.academic);
});

it("words validation errors plainly", () => {
  const message = (progress: number) => schemas.learningItems.shape.progress.safeParse(progress).error?.issues[0]?.message;
  expect([message(130), message(-1)]).toEqual(["Enter 100 or less", "Enter 0 or more"]);
  expect(schemas.books.shape.totalPages.safeParse(1.5).error?.issues[0]?.message).toBe("Enter a whole number");
});
