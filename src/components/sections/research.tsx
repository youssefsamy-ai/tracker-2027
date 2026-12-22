"use client";

import { Plus } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { ExternalLink, ItemsEditor, LinkList, linksField } from "@/components/items-editor";
import { RecordRow, useRecordForm, type FormSpec } from "@/components/record-form";
import { Card, CareerLink, PageLoading } from "@/components/ui";
import { formatDate, relativeDay, type DateStr } from "@/lib/dates";
import { updateRecord } from "@/lib/db";
import { useDay, useRows, type Day } from "@/lib/hooks";
import { reportError } from "@/lib/notify";
import type { Rec } from "@/lib/schema";

type Project = Rec<"researchProjects">;
const STATUS: Record<Project["status"], string> = {
  exploring: "Exploring", preparing: "Preparing", contacted: "Contacted professor", discussing: "Discussing", active: "Active",
  paused: "Paused", completed: "Completed", notProceeding: "Not proceeding",
};
const KIND = { task: "Task", milestone: "Milestone", deliverable: "Draft, poster, paper or talk" } as const;
const joined = (parts: (string | null | false)[]) => parts.filter(Boolean).join(", ");
const isOpen = (p: Project) => !p.archived && p.status !== "completed" && p.status !== "notProceeding";

const projectSpec: FormSpec<"researchProjects"> = {
  table: "researchProjects",
  noun: "project",
  deleteNote: "Its meetings and tasks are deleted too.",
  fields: [
    { key: "title", label: "Project title or working idea", type: "text", required: true },
    { key: "topic", label: "Research interest", type: "text" },
    { key: "status", label: "Status", type: "select", options: Object.entries(STATUS).map(([value, label]) => ({ value, label })) },
    { key: "nextAction", label: "Next action", type: "text" },
    { key: "nextActionDate", label: "Next action date", type: "date" },
    { key: "question", label: "Research question or problem", type: "textarea" },
    { key: "professor", label: "Professor", type: "text", hint: "Adding a name doesn't mean they've agreed to supervise.", more: true },
    { key: "department", label: "Department", type: "text", more: true },
    { key: "contact", label: "Contact details", type: "text", more: true },
    { key: "literatureStatus", label: "Literature review status", type: "text", suggestions: ["Not started", "Collecting papers", "Reading", "Writing", "Done"], more: true },
    {
      key: "papers", label: "Papers and background reading", type: "custom", more: true,
      render: (value, onChange) => (
        <ItemsEditor noun="paper" value={value} onChange={onChange} blank={() => ({ id: crypto.randomUUID(), title: "", authors: "", link: "", notes: "" })}
          columns={[{ key: "title", label: "Title", wide: true }, { key: "authors", label: "Authors" }, { key: "link", label: "Link or DOI" }, { key: "notes", label: "Notes", wide: true }]} />
      ),
    },
    { key: "experimentNotes", label: "Experiment or implementation notes", type: "textarea", more: true },
    { ...linksField("links", "Repository and document links"), more: true },
    { key: "notes", label: "Notes", type: "textarea", more: true },
    { key: "archived", label: "Archived", type: "checkbox", more: true },
  ],
};

const meetingSpec: FormSpec<"researchMeetings"> = {
  table: "researchMeetings",
  noun: "meeting",
  fields: [
    { key: "date", label: "Date", type: "date", required: true },
    { key: "discussion", label: "Discussion", type: "textarea" },
    { key: "decisions", label: "Decisions", type: "textarea" },
    { key: "actionItems", label: "Action items", type: "textarea" },
  ],
};

const taskSpec: FormSpec<"researchTasks"> = {
  table: "researchTasks",
  noun: "research item",
  fields: [
    { key: "title", label: "Title", type: "text", required: true },
    { key: "kind", label: "Type", type: "select", options: Object.entries(KIND).map(([value, label]) => ({ value, label })) },
    { key: "dueDate", label: "Target date", type: "date" },
    { key: "done", label: "Done", type: "checkbox" },
    { key: "notes", label: "Notes", type: "textarea" },
  ],
};

/** A DOI or web address becomes a link; anything else stays text. */
function paperLink(link: string): string | null {
  const doi = link.trim().match(/^(?:doi:\s*)?(10\.\d{4,9}\/\S+)$/i);
  if (doi) return `https://doi.org/${encodeURI(doi[1]!)}`;
  return /^https?:\/\/\S+$/i.test(link.trim()) ? link.trim() : null;
}

function ProjectView({ project: p, today, onEdit }: { project: Project; today: DateStr; onEdit: () => void }) {
  const meetings = useRows("researchMeetings").filter((m) => m.projectId === p.id).sort((a, b) => (a.date > b.date ? -1 : 1));
  const tasks = useRows("researchTasks").filter((t) => t.projectId === p.id).sort((a, b) => (a.dueDate ?? "9999").localeCompare(b.dueDate ?? "9999"));
  const meeting = useRecordForm(meetingSpec);
  const task = useRecordForm(taskSpec);
  const timeline = [
    ...meetings.map((m) => ({ id: m.id, date: m.date, text: "Meeting", done: m.date <= today })),
    ...tasks.filter((t) => t.dueDate).map((t) => ({ id: t.id, date: t.dueDate!, text: t.title, done: t.done })),
  ].sort((a, b) => a.date.localeCompare(b.date));
  const notes = ([["Research question", p.question], ["Literature review", p.literatureStatus], ["Experiment notes", p.experimentNotes], ["Contact", p.contact], ["Notes", p.notes]] as const).filter(([, v]) => v);

  return (
    <Card title={p.title} action={<button className="btn" aria-label={`Edit ${p.title}`} onClick={onEdit}>Edit</button>}>
      <p className="text-muted">{joined([STATUS[p.status], p.topic, p.professor, p.department])}</p>
      <div className="mt-4 grid gap-x-10 gap-y-6 lg:grid-cols-2">
        <div>
          <h3 className="font-medium">Tasks and milestones</h3>
          <ul>
            {tasks.map((t) => (
              <RecordRow key={t.id} title={t.title} detail={joined([KIND[t.kind], t.dueDate && `${formatDate(t.dueDate)}${t.done ? "" : ` (${relativeDay(today, t.dueDate)})`}`, t.notes])} onEdit={() => task.edit(t)}
                lead={
                  <label className="grid size-11 shrink-0 cursor-pointer place-items-center">
                    <input type="checkbox" className="size-5 accent-accent" aria-label={`${t.title}: done`} checked={t.done} onChange={(e) => void updateRecord("researchTasks", t.id, { done: e.target.checked }).catch(reportError)} />
                  </label>
                } />
            ))}
          </ul>
          <button className="btn mt-2" onClick={() => task.add({ projectId: p.id, kind: "task" })}><Plus size={18} aria-hidden /> Add research item</button>
          <h3 className="mt-6 font-medium">Meetings</h3>
          <ul>
            {meetings.map((m) => (
              <RecordRow key={m.id} title={formatDate(m.date)} onEdit={() => meeting.edit(m)}
                detail={([["Discussion", m.discussion], ["Decisions", m.decisions], ["Action items", m.actionItems]] as const).filter(([, v]) => v).map(([label, v]) => <p key={label} className="whitespace-pre-wrap">{label}: {v}</p>)} />
            ))}
          </ul>
          <button className="btn mt-2" onClick={() => meeting.add({ projectId: p.id, date: today })}><Plus size={18} aria-hidden /> Add meeting</button>
        </div>
        <div className="space-y-6">
          {timeline.length > 0 && (
            <div>
              <h3 className="mb-2 font-medium">Timeline</h3>
              <ol className="ml-1.5 border-l-2 border-line">
                {timeline.map((e) => (
                  <li key={e.id} className="relative pb-3 pl-5">
                    <span aria-hidden className={`absolute top-1.5 -left-[7px] size-3 rounded-full border-2 border-accent ${e.done ? "bg-accent" : "bg-surface"}`} />
                    <p className="break-words">{e.text}<span className="sr-only">{e.done ? ", done" : ", to do"}</span></p>
                    <p className="text-sm text-muted">{formatDate(e.date)}</p>
                  </li>
                ))}
              </ol>
            </div>
          )}
          {notes.length > 0 && <dl className="space-y-3">{notes.map(([label, value]) => <div key={label}><dt className="text-sm text-muted">{label}</dt><dd className="break-words whitespace-pre-wrap">{value}</dd></div>)}</dl>}
          {p.papers.length > 0 && (
            <div>
              <h3 className="mb-1 font-medium">Papers</h3>
              <ul className="space-y-2">
                {p.papers.map((paper) => {
                  const href = paperLink(paper.link);
                  return <li key={paper.id}><p>{href ? <ExternalLink href={href}>{paper.title}</ExternalLink> : paper.title}</p><p className="text-sm break-words text-muted">{joined([paper.authors, !href && paper.link, paper.notes])}</p></li>;
                })}
              </ul>
            </div>
          )}
          <LinkList links={p.links} />
        </div>
      </div>
      {meeting.form}{task.form}
    </Card>
  );
}

const nextActions = (projects: Project[]) =>
  projects.filter((p) => isOpen(p) && p.nextAction).sort((a, b) => (a.nextActionDate ?? "9999").localeCompare(b.nextActionDate ?? "9999"));

function NextActions({ projects, today }: { projects: Project[]; today: DateStr }) {
  const next = nextActions(projects);
  if (!next.length) return <p className="text-muted">No next action set.</p>;
  return (
    <ul className="space-y-3">
      {next.map((p) => (
        <li key={p.id} className="flex justify-between gap-4">
          <span className="min-w-0 break-words">{p.nextAction}<span className="block text-sm text-muted">{p.title}</span></span>
          <span className="shrink-0 text-muted">{p.nextActionDate ? relativeDay(today, p.nextActionDate) : "No date"}</span>
        </li>
      ))}
    </ul>
  );
}

export function ResearchPage() {
  const day = useDay();
  const all = useRows("researchProjects");
  const form = useRecordForm(projectSpec);
  const [closed, setClosed] = useState(false);
  if (!day) return <PageLoading />;
  const open = all.filter(isOpen);
  const shown = closed ? all.filter((p) => !isOpen(p)) : open;
  return (
    <div className="space-y-6">
      <CareerLink />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1>Research</h1>
        <button className="btn btn-primary" onClick={() => form.add({ status: "exploring" })}><Plus size={18} aria-hidden /> Add project</button>
      </div>
      {open.length > 0 && <Card title="Next actions"><NextActions projects={all} today={day.today} /></Card>}
      {all.length > open.length && <button className="btn" onClick={() => setClosed(!closed)}>{closed ? "Show open projects" : `Show finished and archived (${all.length - open.length})`}</button>}
      {shown.map((p) => <ProjectView key={p.id} project={p} today={day.today} onEdit={() => form.edit(p)} />)}
      {!all.length && <p className="max-w-prose text-muted">Start with a topic you&apos;re curious about. You can add a professor, papers and meetings as things develop.</p>}
      {form.form}
    </div>
  );
}

/** For the Overview. */
export function ResearchNext({ day }: { day: Day }) {
  return (
    <div>
      <NextActions projects={useRows("researchProjects")} today={day.today} />
      <p className="mt-3"><Link href="/research/" className="link">Open Research</Link></p>
    </div>
  );
}
