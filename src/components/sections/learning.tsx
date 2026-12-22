"use client";

import { Plus } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { ExternalLink } from "@/components/items-editor";
import { RecordRow, useRecordForm, type FormSpec } from "@/components/record-form";
import { TrendChart } from "@/components/trend-chart";
import { Card, CareerLink, PageLoading, Progress } from "@/components/ui";
import { formatDate, relativeDay } from "@/lib/dates";
import { createRecord, updateRecord } from "@/lib/db";
import { useDay, useRows, type Day } from "@/lib/hooks";
import type { Rec } from "@/lib/schema";
import { totalsByDate, weekDates } from "@/lib/stats";
import { PRIORITY } from "./academics";

type Item = Rec<"learningItems">;
type Track = Item["track"];

const STATUS: Record<Item["status"], string> = { interested: "Interested", planned: "Planned", inProgress: "In progress", completed: "Completed", paused: "Paused", dropped: "Dropped" };
const TOPICS: Record<Track, string[]> = {
  skills: ["Software Engineering", "Artificial Intelligence", "Machine learning", "Deep learning", "Data science", "Algorithms", "Cloud", "DevOps"],
  finance: ["Investing basics", "Markets", "Risk", "Portfolio theory", "Trading", "Valuation"],
};
const VIEWS = {
  active: { label: "Active", match: (i: Item) => i.status === "inProgress" },
  backlog: { label: "Backlog", match: (i: Item) => ["interested", "planned", "paused"].includes(i.status) },
  completed: { label: "Completed", match: (i: Item) => i.status === "completed" },
  certificates: { label: "Certificates", match: (i: Item) => i.certificate },
  dropped: { label: "Dropped", match: (i: Item) => i.status === "dropped" },
} as const;
type View = keyof typeof VIEWS;

const RANK = { high: 0, medium: 1, low: 2 };
const joined = (parts: (string | null | false)[]) => parts.filter(Boolean).join(", ");
const hoursText = (minutes: number) => `${(minutes / 60).toLocaleString("en-GB", { maximumFractionDigits: 1 })} hours`;

function itemSpec(track: Track, opportunities: Rec<"opportunities">[], today: string): FormSpec<"learningItems"> {
  const fields: FormSpec<"learningItems">["fields"] = [
    { key: "title", label: "Course or resource", type: "text", required: true },
    { key: "topic", label: "Topic", type: "text", suggestions: TOPICS[track] },
    { key: "status", label: "Status", type: "select", options: Object.entries(STATUS).map(([value, label]) => ({ value, label })) },
    { key: "progress", label: "Progress %", type: "number" },
    { key: "url", label: "Link", type: "text" },
    { key: "provider", label: "Platform or provider", type: "text", more: true },
    { key: "priority", label: "Priority", type: "select", emptyLabel: "Not set", options: PRIORITY, more: true },
    { key: "startDate", label: "Started", type: "date", more: true },
    { key: "targetDate", label: "Target completion", type: "date", more: true },
    { key: "completedDate", label: "Completed on", type: "date", hint: "Left empty, today is used when the status is Completed.", more: true },
    { key: "estimatedHours", label: "Estimated hours", type: "number", hint: "Actual hours come from your learning sessions.", more: true },
    { key: "certificate", label: "Certificate earned", type: "checkbox", more: true },
    { key: "keySkills", label: track === "skills" ? "Key skills learned" : "Key concepts learned", type: "textarea", more: true },
    ...(track === "skills"
      ? ([
          { key: "project", label: "Project or practical use", type: "textarea", more: true },
          { key: "opportunityId", label: "Linked opportunity", type: "select", emptyLabel: "None", options: opportunities.map((o) => ({ value: o.id, label: o.name })), more: true },
        ] as const)
      : ([{ key: "practice", label: "Practice or research completed", type: "textarea", more: true }] as const)),
    { key: "notes", label: "Notes", type: "textarea", more: true },
    { key: "archived", label: "Archived", type: "checkbox", more: true },
  ];
  return {
    table: "learningItems",
    noun: "resource",
    deleteNote: "Its learning sessions are deleted too.",
    fields,
    save: (id, values) => {
      const v = values as Partial<Item>;
      const next = { ...v, completedDate: v.status === "completed" ? (v.completedDate ?? today) : null };
      return id ? updateRecord("learningItems", id, next) : createRecord("learningItems", next);
    },
    check: (d) => ({ targetDate: d.startDate && d.targetDate && String(d.targetDate) < String(d.startDate) ? "This is before the start date" : undefined }),
  };
}

const sessionSpec = (items: Item[], today: string): FormSpec<"learningSessions"> => ({
  table: "learningSessions",
  noun: "learning session",
  check: (d) => ({
    date: String(d.date ?? "") > today ? "Choose today or an earlier date" : undefined,
    minutes: typeof d.minutes === "number" && d.minutes <= 0 ? "Enter more than zero" : undefined,
  }),
  fields: [
    { key: "learningItemId", label: "Resource", type: "select", required: true, options: items.map((i) => ({ value: i.id, label: i.title })) },
    { key: "minutes", label: "Minutes", type: "number", required: true },
    { key: "date", label: "Date", type: "date", required: true },
    { key: "notes", label: "Notes", type: "textarea" },
  ],
});

/** Resources, sessions and hours for one track. */
export function LearningTracker({ track, day }: { track: Track; day: Day }) {
  const { settings, today } = day;
  const [view, setView] = useState<View | "archived">("active");
  const items = useRows("learningItems").filter((i) => i.track === track);
  const opportunities = useRows("opportunities");
  const sessions = useRows("learningSessions").filter((s) => items.some((i) => i.id === s.learningItemId));
  const form = useRecordForm(itemSpec(track, opportunities, today));
  const session = useRecordForm(sessionSpec(items.filter((i) => !i.archived), today));

  const week = weekDates(today, settings.weekStart);
  const weekMinutes = sessions.filter((s) => s.date >= week[0]! && s.date <= week[6]!).reduce((sum, s) => sum + s.minutes, 0);
  const target = track === "skills" ? settings.learningWeeklyHours : null;
  const live = items.filter((i) => !i.archived);
  const shown = (view === "archived" ? items.filter((i) => i.archived) : live.filter(VIEWS[view].match))
    .sort((a, b) => (a.priority ? RANK[a.priority] : 3) - (b.priority ? RANK[b.priority] : 3) || a.title.localeCompare(b.title));
  const recent = [...sessions].sort((a, b) => (a.date > b.date ? -1 : 1)).slice(0, 5);

  return (
    <>
      <Card title={track === "skills" ? "Courses and resources" : "Trading and investing study"} action={<button className="btn" onClick={() => form.add({ track, status: "interested", progress: 0 })}><Plus size={18} aria-hidden /> Add resource</button>}>
        <select className="field mb-2 w-auto!" aria-label="Show" value={view} onChange={(e) => setView(e.target.value as typeof view)}>
          {(Object.keys(VIEWS) as View[]).map((v) => <option key={v} value={v}>{VIEWS[v].label} ({live.filter(VIEWS[v].match).length})</option>)}
          <option value="archived">Archived ({items.length - live.length})</option>
        </select>
        <ul>
          {shown.map((i) => {
            const minutes = sessions.filter((s) => s.learningItemId === i.id).reduce((sum, s) => sum + s.minutes, 0);
            const linked = opportunities.find((o) => o.id === i.opportunityId);
            return (
              <RecordRow key={i.id} title={i.title} onEdit={() => form.edit(i)}
                detail={
                  <>
                    <p>{joined([i.provider, i.topic, STATUS[i.status], i.completedDate && formatDate(i.completedDate), i.certificate && "certificate earned", i.targetDate && i.status !== "completed" && `target ${relativeDay(today, i.targetDate)}`])}</p>
                    {(minutes > 0 || i.estimatedHours !== null) && <p>{hoursText(minutes)} recorded{i.estimatedHours !== null && ` of about ${i.estimatedHours}`}</p>}
                    {linked && <p>For {linked.name}</p>}
                    {i.url && <p><ExternalLink href={i.url}>Open resource</ExternalLink></p>}
                  </>
                }
              >
                {(i.status === "inProgress" || i.status === "paused") && <div className="mt-2"><Progress label="Progress" value={i.progress} max={100} text={`${i.progress}%`} /></div>}
              </RecordRow>
            );
          })}
        </ul>
        {!shown.length && <p className="py-2 text-muted">{items.length ? "Nothing in this view." : "Add a course, book or other resource to begin."}</p>}
        {track === "finance" && <p className="mt-3 text-sm text-muted">For learning only. Never enter account numbers or brokerage logins.</p>}
        {form.form}
      </Card>
      <Card title="Learning hours" action={<button className="btn" disabled={!live.length} onClick={() => session.add({ date: today, learningItemId: (live.find((i) => i.status === "inProgress") ?? live[0])?.id })}><Plus size={18} aria-hidden /> Log session</button>}>
        {target ? <Progress label="This week" value={weekMinutes / 60} max={target} text={`${hoursText(weekMinutes)} of ${target}`} /> : (
          <p>{hoursText(weekMinutes)} this week {track === "skills" && <Link href="/settings/#learningWeeklyHours" className="text-sm text-muted link">Set a weekly target</Link>}</p>
        )}
        {sessions.length > 0 && (
          <div className="mt-5 grid gap-x-10 gap-y-6 lg:grid-cols-2">
            <TrendChart name="Learning hours" unit="hours" combine="sum" year={settings.year} anchor={day.max} weekStart={settings.weekStart} values={totalsByDate(sessions, (s) => s.minutes / 60)} />
            <div>
              <h3 className="font-medium">Recent sessions</h3>
              <ul>{recent.map((s) => <RecordRow key={s.id} title={items.find((i) => i.id === s.learningItemId)?.title ?? "Session"} detail={joined([formatDate(s.date), `${s.minutes} min`, s.notes])} onEdit={() => session.edit(s)} />)}</ul>
            </div>
          </div>
        )}
        {session.form}
      </Card>
    </>
  );
}

export function SkillsPage() {
  const day = useDay();
  if (!day) return <PageLoading />;
  return <div className="space-y-6"><CareerLink /><h1>Skills &amp; Learning</h1><LearningTracker track="skills" day={day} /></div>;
}
