"use client";

import { ChevronLeft, ChevronRight, Plus } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { ItemsEditor, LinkList, linksField } from "@/components/items-editor";
import { RecordRow, useRecordForm, type FormSpec } from "@/components/record-form";
import { Card, NumberInput, PageLoading, Progress, Row, TextInput } from "@/components/ui";
import { addDays, addMonths, formatDate, monthDates, monthOf, relativeDay, type DateStr } from "@/lib/dates";
import { saveAcademic, updateRecord } from "@/lib/db";
import { byTerm, courseGrade, estimateGpa } from "@/lib/grades";
import { useDay, useRows, type Day } from "@/lib/hooks";
import { reportError } from "@/lib/notify";
import type { Rec, Settings } from "@/lib/schema";
import { weekDates } from "@/lib/stats";

type Course = Rec<"courses">;
type Assessment = Rec<"assessments">;
type StudyTask = Rec<"studyTasks">;

export const PRIORITY = [{ value: "high", label: "High" }, { value: "medium", label: "Medium" }, { value: "low", label: "Low" }] as const;
const KIND: Record<StudyTask["kind"], string> = { task: "Study task", revision: "Revision session", deadline: "Assignment or project", exam: "Exam" };
const TASK_STATUS = [{ value: "todo", label: "To do" }, { value: "inProgress", label: "In progress" }, { value: "done", label: "Done" }];
const saving = (promise: Promise<unknown>) => void promise.catch(reportError);
const joined = (parts: (string | null | false | undefined)[]) => parts.filter(Boolean).join(", ");
const number = (n: number, digits = 1) => n.toLocaleString("en-GB", { maximumFractionDigits: digits });

const courseSpec: FormSpec<"courses"> = {
  table: "courses",
  noun: "course",
  deleteNote: "Its assessments are deleted too. Study tasks stay, without a course.",
  check: (d) => {
    const total = ((d.components as Course["components"] | undefined) ?? []).reduce((sum, c) => sum + (c.weight ?? 0), 0);
    return { components: total > 100.05 ? `Weights add up to ${number(total, 2)}%. They can't pass 100%.` : undefined };
  },
  fields: [
    { key: "name", label: "Course name", type: "text", required: true },
    { key: "code", label: "Course code", type: "text" },
    { key: "term", label: "Semester", type: "text", hint: "For example, Spring 2027." },
    { key: "requirement", label: "Major requirement", type: "select", emptyLabel: "Not CS1 or CS2", options: [{ value: "CS1", label: "This is CS1" }, { value: "CS2", label: "This is CS2" }] },
    { key: "targetGrade", label: "Target grade", type: "text" },
    { key: "credits", label: "Credit hours", type: "number" },
    { key: "currentGrade", label: "Current grade", type: "text", hint: "As your instructor reports it. Optional." },
    {
      key: "components", label: "Grade components", type: "custom",
      hint: "Copy these from your syllabus. You can save before they reach 100%.",
      render: (value, onChange) => (
        <ItemsEditor
          noun="component" value={value} onChange={onChange}
          blank={() => ({ id: crypto.randomUUID(), name: "", weight: null, combine: "points" })}
          columns={[
            { key: "name", label: "Name, such as Quizzes", wide: true },
            { key: "weight", label: "Weight %", type: "number" },
            { key: "combine", label: "How scores combine", options: [{ value: "points", label: "Total points" }, { value: "equal", label: "Each counts equally" }] },
          ]}
          footer={(items) => items.length > 0 && <p className="text-sm text-muted">Total: {number(items.reduce((sum, i) => sum + ((i.weight as number | null) ?? 0), 0), 2)}% of 100%</p>}
        />
      ),
    },
    { key: "finalGrade", label: "Final grade", type: "text", hint: "Add this once it's official. The course then moves to your history.", more: true },
    { key: "inOfficialGpa", label: "My official GPA already includes this course", type: "checkbox", more: true },
    { key: "instructor", label: "Instructor", type: "text", more: true },
    { ...linksField("links", "Course materials"), more: true },
    { key: "notes", label: "Notes", type: "textarea", more: true },
    { key: "archived", label: "Archived", type: "checkbox", more: true },
  ],
};

const assessmentSpec = (course: Course | undefined): FormSpec<"assessments"> => ({
  table: "assessments",
  noun: "assessment",
  check: (d) => ({ maxScore: typeof d.score === "number" && !d.maxScore ? "Add the maximum score too" : undefined }),
  fields: [
    { key: "title", label: "Title", type: "text", required: true },
    { key: "componentId", label: "Grade component", type: "select", emptyLabel: "Not set", options: course?.components.map((c) => ({ value: c.id, label: c.name || "Unnamed" })) },
    { key: "dueDate", label: "Submission deadline", type: "date" },
    { key: "date", label: "Assessment date", type: "date", hint: "For exams, quizzes and labs." },
    { key: "score", label: "Score earned", type: "number" },
    { key: "maxScore", label: "Maximum score", type: "number" },
    { key: "notes", label: "Notes", type: "textarea" },
  ],
});

const taskSpec = (courses: Course[]): FormSpec<"studyTasks"> => ({
  table: "studyTasks",
  noun: "study item",
  fields: [
    { key: "title", label: "Title", type: "text", required: true },
    { key: "kind", label: "Type", type: "select", options: Object.entries(KIND).map(([value, label]) => ({ value, label })) },
    { key: "courseId", label: "Course", type: "select", emptyLabel: "No course", options: courses.map((c) => ({ value: c.id, label: c.name })) },
    { key: "date", label: "Date or deadline", type: "date" },
    { key: "minutes", label: "Minutes studied", type: "number", hint: "Counts towards weekly hours once done." },
    { key: "priority", label: "Priority", type: "select", emptyLabel: "Not set", options: PRIORITY },
    { key: "status", label: "Status", type: "select", options: TASK_STATUS },
    { key: "notes", label: "Notes", type: "textarea" },
  ],
});

const scoreText = (a: Assessment) => (a.score !== null && a.maxScore ? `${number(a.score, 2)}/${number(a.maxScore, 2)}` : null);
const isDone = (a: Assessment) => a.score !== null;

/** Work with a date: study items plus unscored assessments, each edited where it lives. */
type Work = { key: string; date: DateStr | null; title: string; courseId: string | null; detail: string; task?: StudyTask; assessment?: Assessment };

function toWork(tasks: StudyTask[], assessments: Assessment[]): Work[] {
  return [
    ...tasks.map((t) => ({
      key: t.id, date: t.date, title: t.title, courseId: t.courseId, task: t,
      detail: joined([KIND[t.kind], t.priority && `${t.priority} priority`, t.status === "inProgress" && "in progress", t.minutes !== null && `${t.minutes} min`]),
    })),
    ...assessments.map((a) => ({
      key: a.id, date: a.dueDate ?? a.date, title: a.title, courseId: a.courseId, assessment: a,
      detail: joined([a.dueDate ? "Submission" : "Assessment", scoreText(a)]),
    })),
  ].sort((a, b) => (a.date ?? "9999").localeCompare(b.date ?? "9999") || a.title.localeCompare(b.title));
}

const requirementOf = (courses: Course[], name: "CS1" | "CS2") => courses.find((c) => c.requirement === name && !c.archived);

function GradeLine({ course, assessments }: { course: Course; assessments: Assessment[] }) {
  const grade = courseGrade(course, assessments);
  return (
    <div className="space-y-2">
      {grade.percent !== null && (
        <p>
          <span className="text-2xl font-bold tabular-nums">{number(grade.percent)}%</span>{" "}
          <span className="text-muted">so far, across {number(grade.covered)}% of the course weight</span>
        </p>
      )}
      {grade.missing.map((line) => <p key={line} className="text-sm text-muted">{line}</p>)}
    </div>
  );
}

function CourseCard({ course, assessments, onEdit }: { course: Course; assessments: Assessment[]; onEdit: () => void }) {
  const mine = assessments.filter((a) => a.courseId === course.id).sort((a, b) => (a.dueDate ?? a.date ?? "9999").localeCompare(b.dueDate ?? b.date ?? "9999"));
  const form = useRecordForm(assessmentSpec(course));
  const grade = courseGrade(course, assessments);
  return (
    <Card title={course.requirement && course.name !== course.requirement ? `${course.requirement}: ${course.name}` : course.name} action={<button className="btn" aria-label={`Edit ${course.name}`} onClick={onEdit}>Edit</button>}>
      <dl className="mb-4 flex gap-8">
        <div><dt className="text-sm text-muted">Target</dt><dd className="text-xl font-semibold">{course.targetGrade || "Not set"}</dd></div>
        <div><dt className="text-sm text-muted">{course.finalGrade ? "Final" : "Current"}</dt><dd className="text-xl font-semibold">{course.finalGrade || course.currentGrade || "Not entered"}</dd></div>
      </dl>
      {joined([course.code, course.term, course.instructor]) && <p className="mb-3 text-muted">{joined([course.code, course.term, course.instructor])}</p>}
      <GradeLine course={course} assessments={assessments} />
      {grade.percent !== null && <p className="mt-2 text-sm text-muted">An estimate from what you entered. Your instructor&apos;s rules decide the official grade.</p>}
      {grade.components.length > 0 && (
        <details className="mt-2">
          <summary className="min-h-11 content-center text-sm underline underline-offset-4">Grade components</summary>
          <ul className="text-sm">
            {grade.components.map((c) => <li key={c.id} className="flex justify-between gap-4 border-b border-line py-2"><span>{c.name} ({number(c.weight, 2)}%)</span><span className="tabular-nums">{c.percent === null ? "No scores" : `${number(c.percent)}%`}</span></li>)}
          </ul>
        </details>
      )}
      <h3 className="mt-4 font-medium">Assessments</h3>
      <ul>
        {mine.map((a) => (
          <RecordRow key={a.id} title={a.title} onEdit={() => form.edit(a)}
            detail={joined([course.components.find((c) => c.id === a.componentId)?.name, a.dueDate && `due ${formatDate(a.dueDate)}`, a.date && formatDate(a.date), scoreText(a)])} />
        ))}
      </ul>
      <button className="btn mt-2" onClick={() => form.add({ courseId: course.id })}><Plus size={18} aria-hidden /> Add assessment</button>
      {course.links.length > 0 && <div className="mt-4"><LinkList links={course.links} /></div>}
      {course.notes && <p className="mt-3 text-sm break-words whitespace-pre-wrap text-muted">{course.notes}</p>}
      {form.form}
    </Card>
  );
}

function Declaration({ settings, today }: { settings: Settings; today: DateStr }) {
  const a = settings.academic;
  return (
    <Card title="Declaring Computer Science">
      <p className="mb-2 max-w-prose">Earning an A in both CS1 and CS2 is the key requirement for declaring the major.</p>
      <label className="flex min-h-11 cursor-pointer items-center gap-3">
        <input type="checkbox" className="size-5 accent-accent" checked={a.declarationReviewed} onChange={(e) => saving(saveAcademic({ declarationReviewed: e.target.checked }))} />
        CS major declaration requirements reviewed
      </label>
      <Row label="Declaration deadline" hint={a.declarationDeadline ? relativeDay(today, a.declarationDeadline) : "From the official AUC source"}>
        <input type="date" className="field w-40!" aria-label="Declaration deadline" value={a.declarationDeadline ?? ""} onChange={(e) => saving(saveAcademic({ declarationDeadline: e.target.value || null }))} />
      </Row>
      <TextInput label="Official process, steps and links" rows={3} value={a.declarationNotes} onSave={(declarationNotes) => saving(saveAcademic({ declarationNotes }))} />
    </Card>
  );
}

function StudyPlan({ day, courses, tasks, assessments }: { day: Day; courses: Course[]; tasks: StudyTask[]; assessments: Assessment[] }) {
  const [view, setView] = useState<"week" | "month" | "all">("week");
  const [chosen, setAnchor] = useState<DateStr | null>(null);
  const [filter, setFilter] = useState("all");
  const [showDone, setShowDone] = useState(false);
  const { settings, today } = day;
  const anchor = chosen ?? today;
  const taskForm = useRecordForm(taskSpec(courses));
  const [openCourse, setOpenCourse] = useState<Course | undefined>();
  const assessmentForm = useRecordForm(assessmentSpec(openCourse));

  const dates = view === "week" ? weekDates(anchor, settings.weekStart) : monthDates(monthOf(anchor));
  const first = dates[0]!;
  const last = dates.at(-1)!;
  const courseOf = (id: string | null) => courses.find((c) => c.id === id);
  const matches = (id: string | null) => {
    const requirement = courseOf(id)?.requirement ?? null;
    return filter === "all" || (filter === "other" ? requirement === null : filter === requirement);
  };
  const done = (w: Work) => (w.task ? w.task.status === "done" : isDone(w.assessment!));
  const shown = toWork(tasks, assessments).filter((w) => matches(w.courseId) && (view === "all" || (w.date && w.date >= first && w.date <= last)) && (showDone || !done(w)));
  const week = weekDates(anchor, settings.weekStart);
  const hours = tasks.filter((t) => t.status === "done" && t.date && t.date >= week[0]! && t.date <= week[6]!).reduce((sum, t) => sum + (t.minutes ?? 0), 0) / 60;
  const move = (by: number) => setAnchor(view === "week" ? addDays(anchor, by * 7) : addMonths(`${monthOf(anchor)}-01`, by));

  return (
    <Card title="Study plan" action={<button className="btn" onClick={() => taskForm.add({ kind: "task", status: "todo", date: view === "all" || (today >= first && today <= last) ? today : first })}><Plus size={18} aria-hidden /> Add study item</button>}>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <select className="field w-auto!" aria-label="Period" value={view} onChange={(e) => setView(e.target.value as typeof view)}>
          <option value="week">Week</option><option value="month">Month</option><option value="all">All dates</option>
        </select>
        <select className="field w-auto!" aria-label="Course" value={filter} onChange={(e) => setFilter(e.target.value)}>
          <option value="all">All courses</option><option value="CS1">CS1</option><option value="CS2">CS2</option><option value="other">Other courses</option>
        </select>
        <label className="flex min-h-11 cursor-pointer items-center gap-2 px-1"><input type="checkbox" className="size-5 accent-accent" checked={showDone} onChange={(e) => setShowDone(e.target.checked)} /> Show done</label>
      </div>
      {view !== "all" && (
        <div className="mb-2 flex items-center gap-2">
          <button className="btn px-2.5" aria-label={`Previous ${view}`} onClick={() => move(-1)}><ChevronLeft size={20} aria-hidden /></button>
          <p aria-live="polite" className="font-medium">{view === "week" ? `${formatDate(first, { day: "numeric", month: "short" })} to ${formatDate(last, { day: "numeric", month: "short", year: "numeric" })}` : formatDate(first, { month: "long", year: "numeric" })}</p>
          <button className="btn px-2.5" aria-label={`Next ${view}`} onClick={() => move(1)}><ChevronRight size={20} aria-hidden /></button>
        </div>
      )}
      <ul>
        {shown.map((w) => (
          <RecordRow
            key={w.key} title={w.title}
            detail={joined([w.date && `${formatDate(w.date, { weekday: "short", day: "numeric", month: "short" })} (${relativeDay(today, w.date)})`, courseOf(w.courseId)?.name, w.detail])}
            onEdit={() => {
              if (w.task) return taskForm.edit(w.task);
              setOpenCourse(courseOf(w.courseId));
              assessmentForm.edit(w.assessment!);
            }}
            lead={w.task && (
              <label className="grid size-11 shrink-0 cursor-pointer place-items-center">
                <input type="checkbox" className="size-5 accent-accent" aria-label={`${w.title}: done`} checked={w.task.status === "done"} onChange={(e) => saving(updateRecord("studyTasks", w.task!.id, { status: e.target.checked ? "done" : "todo" }))} />
              </label>
            )}
          />
        ))}
      </ul>
      {!shown.length && <p className="py-2 text-muted">Nothing here. Change the filters, or add a study item.</p>}
      <div className="mt-5 border-t border-line pt-4">
        {settings.studyWeeklyHours ? <Progress label="Studied this week" value={hours} max={settings.studyWeeklyHours} text={`${number(hours)} of ${number(settings.studyWeeklyHours)} hours`} /> : (
          <p className="flex justify-between gap-4"><span>Studied this week <Link href="/settings/#studyWeeklyHours" className="text-sm text-muted underline underline-offset-4">Set a weekly target</Link></span><span className="font-medium">{number(hours)} hours</span></p>
        )}
      </div>
      {taskForm.form}{assessmentForm.form}
    </Card>
  );
}

function Gpa({ settings, courses }: { settings: Settings; courses: Course[] }) {
  const estimate = estimateGpa(courses, settings);
  const { officialGpa, officialCredits } = settings.academic;
  const terms = byTerm(courses.filter((c) => c.finalGrade.trim() || c.term.trim()));
  return (
    <Card title="Cumulative GPA">
      <div className="grid gap-x-10 gap-y-6 lg:grid-cols-2">
        <div>
          <Row label="Target"><p className="text-xl font-semibold tabular-nums">{settings.gpaTarget.toFixed(2)}</p></Row>
          <Row label="Official cumulative GPA" hint="From your AUC record"><NumberInput label="Official cumulative GPA" max={10} value={officialGpa} onSave={(v) => saving(saveAcademic({ officialGpa: v }))} /></Row>
          <Row label="Credits it covers"><NumberInput label="Credits covered by the official GPA" max={1000} value={officialCredits} onSave={(v) => saving(saveAcademic({ officialCredits: v }))} /></Row>
        </div>
        <div>
          {estimate.gpa === null ? <p className="text-muted">An estimate appears once you enter an official GPA with its credits, or final grades with credit hours.</p> : (
            <div className="space-y-3">
              <Progress label="Estimated cumulative GPA" value={estimate.gpa} max={settings.gpaTarget} text={`${estimate.gpa.toFixed(2)} of ${settings.gpaTarget.toFixed(2)}`} />
              <p className="text-sm text-muted">Estimated from {number(estimate.credits)} credits and the grade points you entered. AUC&apos;s own calculation is the official one. Every semester adds to this number, so no single one decides it.</p>
            </div>
          )}
          <ul className="mt-3 space-y-1 text-sm">{estimate.problems.map((p) => <li key={p}>{p}</li>)}</ul>
          {!settings.gradeScale.length && <p className="mt-2 text-sm"><Link href="/settings/#gradeScale" className="underline underline-offset-4">Enter grade points</Link></p>}
        </div>
      </div>
      <h3 className="mt-6 mb-1 font-medium">Semester history</h3>
      {!terms.length && <p className="text-muted">Give a course a semester or a final grade to see it here.</p>}
      <ul>
        {terms.map(({ term, courses: list }) => {
          const { gpa } = estimateGpa(list, settings, false);
          return (
            <li key={term} className="border-b border-line py-3 last:border-b-0">
              <p className="flex justify-between gap-4 font-medium"><span>{term}</span>{gpa !== null && <span className="tabular-nums">Estimated GPA {gpa.toFixed(2)}</span>}</p>
              <p className="text-sm text-muted">{list.map((c) => `${c.name}${c.finalGrade ? ` (${c.finalGrade})` : ""}`).join(", ")}</p>
            </li>
          );
        })}
      </ul>
    </Card>
  );
}

export function AcademicsPage() {
  const day = useDay();
  const all = useRows("courses");
  const assessments = useRows("assessments");
  const tasks = useRows("studyTasks");
  const form = useRecordForm(courseSpec);
  if (!day) return <PageLoading />;
  const priority = (["CS1", "CS2"] as const).map((name) => ({ name, course: requirementOf(all, name) }));
  const others = all.filter((c) => !c.archived && !c.finalGrade.trim() && !priority.some((p) => p.course?.id === c.id));
  const past = all.filter((c) => (c.archived || c.finalGrade.trim()) && !priority.some((p) => p.course?.id === c.id));
  const add = (initial?: Partial<Course>) => form.add({ targetGrade: "A", ...initial });

  return (
    <div className="space-y-6">
      <h1>Academics</h1>
      <div className="grid items-start gap-6 lg:grid-cols-2">
        {priority.map(({ name, course }) => course ? <CourseCard key={name} course={course} assessments={assessments} onEdit={() => form.edit(course)} /> : (
          <Card key={name} title={name}>
            <p className="mb-4">Your target is an A. Add the course when you know its details.</p>
            <button className="btn btn-primary" onClick={() => add({ name, requirement: name })}><Plus size={18} aria-hidden /> Set up {name}</button>
          </Card>
        ))}
      </div>
      <Declaration settings={day.settings} today={day.today} />
      <StudyPlan day={day} courses={all.filter((c) => !c.archived)} tasks={tasks} assessments={assessments} />
      <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
        <h2 className="text-xl">Other courses</h2>
        <button className="btn" onClick={() => add()}><Plus size={18} aria-hidden /> Add course</button>
      </div>
      {others.length ? <div className="grid items-start gap-6 lg:grid-cols-2">{others.map((c) => <CourseCard key={c.id} course={c} assessments={assessments} onEdit={() => form.edit(c)} />)}</div> : <p className="text-muted">No other current courses.</p>}
      <Gpa settings={day.settings} courses={all} />
      {past.length > 0 && (
        <Card title="Finished and archived courses">
          <ul>{past.map((c) => <RecordRow key={c.id} title={c.name} detail={joined([c.term, c.finalGrade && `final grade ${c.finalGrade}`, c.archived && "archived"])} onEdit={() => form.edit(c)} />)}</ul>
        </Card>
      )}
      {form.form}
    </div>
  );
}

/** For the Overview. */
export function AcademicPriorities({ day }: { day: Day }) {
  const courses = useRows("courses");
  const assessments = useRows("assessments");
  const tasks = useRows("studyTasks");
  const next = toWork(tasks.filter((t) => t.status !== "done"), assessments.filter((a) => !isDone(a))).filter((w) => !w.date || w.date >= day.today).slice(0, 5);
  return (
    <div>
      {(["CS1", "CS2"] as const).map((name) => {
        const course = requirementOf(courses, name);
        const grade = course && courseGrade(course, assessments).percent;
        return (
          <p key={name} className="flex justify-between gap-4 border-b border-line py-2.5">
            <span className="font-medium">{name}</span>
            <span>{course ? joined([`Target ${course.targetGrade || "A"}`, course.finalGrade ? `final ${course.finalGrade}` : course.currentGrade ? `current ${course.currentGrade}` : grade != null && `${number(grade)}% so far`]) : "Target A"}</span>
          </p>
        );
      })}
      <ul className="mt-3 space-y-2">
        {next.map((w) => <li key={w.key} className="flex justify-between gap-4"><span className="min-w-0 break-words">{w.title}</span><span className="shrink-0 text-muted">{w.date ? relativeDay(day.today, w.date) : "No date"}</span></li>)}
      </ul>
      {!next.length && <p className="text-muted">No upcoming work.</p>}
      <p className="mt-3"><Link href="/academics/" className="underline underline-offset-4">Open Academics</Link></p>
    </div>
  );
}
