"use client";

import { Check, Pencil, Plus, Sun } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { ItemsEditor } from "@/components/items-editor";
import { useRecordForm, type FormSpec } from "@/components/record-form";
import { AreaDot, PageLoading, Ring } from "@/components/ui";
import { AREA_OPTIONS, AREAS } from "@/lib/areas";
import { formatDate, type DateStr } from "@/lib/dates";
import { createRecord, updateRecord } from "@/lib/db";
import { goalProgress, toggleStep, type Goal } from "@/lib/goals";
import { useDay, useRows } from "@/lib/hooks";
import { reportError } from "@/lib/notify";
import { partOfHour } from "@/lib/planner";
import { AREA_IDS, type AreaId } from "@/lib/schema";

const spec: FormSpec<"goals"> = {
  table: "goals",
  noun: "goal",
  deleteNote: "Its steps are deleted too. Planned tasks stay, without the goal.",
  fields: [
    { key: "title", label: "Goal", type: "text", required: true },
    { key: "area", label: "Part of my life", type: "select", options: AREA_OPTIONS },
    { key: "completedDate", label: "Completed on", type: "date", hint: "Leave empty while you're working on it." },
    { key: "description", label: "Why it matters", type: "textarea" },
    {
      key: "milestones", label: "Steps", type: "custom",
      render: (value, onChange) => <ItemsEditor noun="step" value={value} onChange={onChange} blank={() => ({ id: crypto.randomUUID(), title: "", done: false, doneDate: null })} columns={[{ key: "title", label: "What needs to happen", wide: true }]} />,
    },
    { key: "archived", label: "Archived", type: "checkbox" },
  ],
};

const save = (goal: Goal, patch: Partial<Goal>) => void updateRecord("goals", goal.id, patch).catch(reportError);

function GoalCard({ goal, today, planDate, onEdit }: { goal: Goal; today: DateStr; planDate: DateStr; onEdit: () => void }) {
  const [step, setStep] = useState("");
  const [planned, setPlanned] = useState<string[]>([]);
  const p = goalProgress(goal);
  const plan = (id: string, title: string) =>
    void createRecord("plannerTasks", { title, date: planDate, goalId: goal.id, part: partOfHour(new Date().getHours()) }).then(() => setPlanned((ids) => [...ids, id])).catch(reportError);
  return (
    <article id={goal.id} aria-labelledby={`${goal.id}-title`} className="card scroll-mt-6 p-5 target:border-accent sm:p-6">
      <div className="flex items-start gap-4">
        <Ring value={p.value} size={68} label={`${Math.round(p.value * 100)}% complete`} />
        <div className="min-w-0 flex-1">
          <p className="flex items-center gap-2 text-sm text-muted"><AreaDot area={goal.area} />{AREAS[goal.area].label}</p>
          <h2 id={`${goal.id}-title`} className="mt-0.5 break-words">{goal.title}</h2>
        </div>
        <button className="btn border-transparent bg-transparent px-3" aria-label={`Edit ${goal.title}`} onClick={onEdit}><Pencil size={17} aria-hidden /></button>
      </div>
      {goal.description && <p className="mt-3 break-words whitespace-pre-wrap text-muted">{goal.description}</p>}
      <p className="mt-4 text-sm text-muted">{goal.completedDate ? <span className="text-gold">Completed on {formatDate(goal.completedDate)}</span> : p.total ? `${p.done} done, ${p.total - p.done} to go` : "No steps yet"}</p>
      <ul className="mt-1">
        {goal.milestones.map((m) => (
          <li key={m.id} className="flex items-center gap-1 border-b border-line last:border-b-0">
            <label className="flex min-h-11 flex-1 cursor-pointer items-center gap-3 py-1.5">
              <input type="checkbox" className="check" checked={m.done} onChange={() => save(goal, toggleStep(goal, m.id, today))} />
              <span className={`break-words ${m.done ? "text-muted line-through" : ""}`}>{m.title}</span>
            </label>
            {!m.done && !goal.completedDate && (
              <button className="chip min-h-9 shrink-0 px-3" disabled={planned.includes(m.id)} aria-label={planned.includes(m.id) ? `${m.title}: added to my day` : `Add to my day: ${m.title}`} onClick={() => plan(m.id, m.title)}>
                {planned.includes(m.id) ? <Check size={15} aria-hidden /> : <Sun size={15} aria-hidden />}<span className="hidden sm:inline">{planned.includes(m.id) ? "Added" : "My day"}</span>
              </button>
            )}
          </li>
        ))}
      </ul>
      <form className="mt-3 flex gap-2" onSubmit={(e) => {
        e.preventDefault();
        if (!step.trim()) return;
        save(goal, { milestones: [...goal.milestones, { id: crypto.randomUUID(), title: step.trim(), done: false, doneDate: null }] });
        setStep("");
      }}>
        <input className="field" aria-label={`Add a step to ${goal.title}`} placeholder="Add a step" maxLength={300} value={step} onChange={(e) => setStep(e.target.value)} />
        <button className="btn px-3.5" aria-label="Add step"><Plus size={18} aria-hidden /></button>
      </form>
      <div className="mt-4 flex flex-wrap gap-2">
        <button className="btn text-sm" onClick={() => save(goal, { completedDate: goal.completedDate ? null : today })}>{goal.completedDate ? "Reopen goal" : <><Check size={16} aria-hidden /> Mark complete</>}</button>
        <button className="btn border-transparent bg-transparent text-sm" onClick={() => save(goal, { archived: !goal.archived })}>{goal.archived ? "Restore" : "Archive"}</button>
      </div>
    </article>
  );
}

export function GoalsPage() {
  const day = useDay();
  const all = useRows("goals");
  const form = useRecordForm(spec);
  const [filter, setFilter] = useState<AreaId | "all" | "archived">("all");
  const ready = Boolean(day && all.length);

  // Links arrive with an area or one goal, e.g. #deen or #goal-deen. Cards aren't on the page until the records load.
  useEffect(() => {
    if (!ready) return;
    const go = () => {
      const target = location.hash.slice(1);
      if ((AREA_IDS as readonly string[]).includes(target)) setFilter(target as AreaId);
      else if (target) document.getElementById(target)?.scrollIntoView();
    };
    go();
    addEventListener("hashchange", go);
    return () => removeEventListener("hashchange", go);
  }, [ready]);

  if (!day) return <PageLoading />;
  const live = all.filter((g) => !g.archived);
  const shown = filter === "archived" ? all.filter((g) => g.archived) : filter === "all" ? live : live.filter((g) => g.area === filter);
  const chip = (id: typeof filter, label: string, count: number) => (
    <button key={id} className="chip" aria-pressed={filter === id} onClick={() => setFilter(id)}>{id !== "all" && id !== "archived" && <AreaDot area={id} />}{label} <span className="text-muted tabular-nums">{count}</span></button>
  );
  const planDate = day.today < day.min ? day.min : day.today;
  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <h1>The year I&apos;m <em>building</em></h1>
        <button className="btn btn-primary" onClick={() => form.add({ area: filter === "all" || filter === "archived" ? "academics" : filter })}><Plus size={18} aria-hidden /> New goal</button>
      </header>
      <div role="group" aria-label="Show goals" className="flex flex-wrap gap-2">
        {chip("all", "All", live.length)}
        {AREA_IDS.map((id) => chip(id, AREAS[id].label, live.filter((g) => g.area === id).length))}
        {all.length > live.length && chip("archived", "Archived", all.length - live.length)}
      </div>
      {shown.length > 0 ? (
        // Columns, so a long goal doesn't leave a hole beside a short one.
        <div className="gap-6 lg:columns-2 [&>*]:mb-6 [&>*]:break-inside-avoid">
          {shown.map((g) => <GoalCard key={g.id} goal={g} today={day.today} planDate={planDate} onEdit={() => form.edit(g)} />)}
        </div>
      ) : all.length ? <p className="text-muted">No goals here yet. Add one, or choose another part of your life.</p> : (
        <div className="card p-6">
          <p className="mb-4 max-w-prose">No goals yet. Write your first one, or bring yours in from a backup file.</p>
          <div className="flex flex-wrap gap-3">
            <button className="btn btn-primary" onClick={() => form.add({ area: "academics" })}>Write a goal</button>
            <Link className="btn" href="/settings/">Import a backup</Link>
          </div>
        </div>
      )}
      {form.form}
    </div>
  );
}
