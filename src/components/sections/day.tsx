"use client";

import { ArrowRight, ChevronLeft, ChevronRight, Heart, Pencil, Plus, RefreshCw, Trash2 } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { HabitBoard, recordedHabits } from "@/components/check-in";
import { useRecordForm, type FormSpec } from "@/components/record-form";
import { AreaDot, Card, Choice, NotStarted, NumberInput, PageLoading, Ring, Row, saveDay, TextInput } from "@/components/ui";
import { AFFIRMATIONS, affirmationFor } from "@/lib/affirmations";
import { AREA_OPTIONS, AREAS } from "@/lib/areas";
import { calendarEntries, entriesOn, KINDS } from "@/lib/calendar";
import { addDays, clampDate, daysBetween, formatDate, relativeDay, type DateStr } from "@/lib/dates";
import { createRecord, db, deleteRecord, updateRecord } from "@/lib/db";
import type { Goal } from "@/lib/goals";
import { useAllRows, useClock, useDay, useLogs, useRows, type Day } from "@/lib/hooks";
import { reportError } from "@/lib/notify";
import { areaOf, carriedOver, inPlanOrder, partOfHour, PARTS, setDone, type Part, type PlannerTask } from "@/lib/planner";
import { hrefOf } from "@/lib/sections";
import type { Logs } from "@/lib/stats";
import { PRIORITY } from "./academics";

const saving = (p: Promise<unknown>) => void p.catch(reportError);
const PART_OPTIONS = Object.entries(PARTS).map(([value, label]) => ({ value, label }));

const taskSpec = (goals: Goal[]): FormSpec<"plannerTasks"> => ({
  table: "plannerTasks",
  noun: "task",
  fields: [
    { key: "title", label: "Task", type: "text", required: true },
    { key: "date", label: "Day", type: "date", required: true },
    { key: "part", label: "Part of the day", type: "select", options: PART_OPTIONS },
    {
      key: "time", label: "Time", type: "custom",
      render: (value, onChange) => <input type="time" className="field w-40!" aria-label="Time" value={String(value ?? "")} onChange={(e) => onChange(e.target.value)} />,
    },
    { key: "goalId", label: "Goal", type: "select", emptyLabel: "No goal", options: goals.map((g) => ({ value: g.id, label: g.title })) },
    { key: "priority", label: "Priority", type: "select", emptyLabel: "Not set", options: PRIORITY },
    { key: "area", label: "Part of my life", type: "select", emptyLabel: "Not set", options: AREA_OPTIONS, hint: "Only needed without a goal." },
    { key: "notes", label: "Notes", type: "textarea" },
  ],
});

function TaskRow({ task, goals, today, onEdit, move }: { task: PlannerTask; goals: Goal[]; today: DateStr; onEdit: () => void; move?: { label: string; to: DateStr } }) {
  const goal = goals.find((g) => g.id === task.goalId);
  const area = areaOf(task, goals);
  return (
    <li className="flex items-start gap-1 border-b border-line py-1.5 last:border-b-0">
      <label className="flex min-h-11 min-w-0 flex-1 cursor-pointer items-center gap-3">
        <input type="checkbox" className="check" checked={task.done} onChange={(e) => saving(updateRecord("plannerTasks", task.id, setDone(e.target.checked, today)))} />
        <span className="min-w-0">
          <span className={`block break-words ${task.done ? "text-muted line-through" : ""}`}>{task.title}</span>
          {(task.time || goal || area || task.priority || task.date < today) && (
            <span className="flex flex-wrap items-center gap-x-3 text-sm text-muted">
              {!task.done && task.date < today && <span>From {formatDate(task.date, { weekday: "short", day: "numeric", month: "short" })}</span>}
              {task.time && <span className="tabular-nums">{task.time}</span>}
              {task.priority && <span className={task.priority === "high" ? "text-gold" : ""}>{task.priority[0]!.toUpperCase() + task.priority.slice(1)} priority</span>}
              {(goal || area) && <span className="flex min-w-0 items-center gap-1.5">{area && <AreaDot area={area} />}<span className="break-words">{goal?.title ?? (area && AREAS[area].label)}</span></span>}
            </span>
          )}
        </span>
      </label>
      {move && !task.done && <button className="chip min-h-11 shrink-0 px-3" aria-label={`Move to ${move.label.toLowerCase()}: ${task.title}`} onClick={() => saving(updateRecord("plannerTasks", task.id, { date: move.to }))}><ArrowRight size={15} aria-hidden /><span className="max-sm:hidden">{move.label}</span></button>}
      <button className="btn shrink-0 border-transparent bg-transparent px-3" aria-label={`Edit ${task.title}`} onClick={onEdit}><Pencil size={16} aria-hidden /></button>
    </li>
  );
}

function QuickAdd({ date, isToday }: { date: DateStr; isToday: boolean }) {
  const [title, setTitle] = useState("");
  const [chosen, setPart] = useState<Part | null>(null);
  const part = chosen ?? (isToday ? partOfHour(new Date().getHours()) : "morning");
  return (
    <form className="mt-4 flex flex-wrap gap-2" onSubmit={(e) => {
      e.preventDefault();
      if (!title.trim()) return;
      saving(createRecord("plannerTasks", { title, date, part }).then(() => setTitle("")));
    }}>
      <input className="field min-w-0 flex-1 basis-48" aria-label="Add a task" placeholder="Add a task" maxLength={300} value={title} onChange={(e) => setTitle(e.target.value)} />
      <select className="field w-auto!" aria-label="Part of the day for the new task" value={part} onChange={(e) => setPart(e.target.value as Part)}>{PART_OPTIONS.map((p) => <option key={p.value} value={p.value}>{p.label}</option>)}</select>
      <button className="btn btn-primary"><Plus size={18} aria-hidden /> Add</button>
    </form>
  );
}

function Plan({ day, tasks, goals }: { day: Day; tasks: PlannerTask[]; goals: Goal[] }) {
  const { date, today } = day;
  const data = useAllRows();
  const form = useRecordForm(taskSpec(goals.filter((g) => !g.archived || tasks.some((t) => t.goalId === g.id))));
  const mine = tasks.filter((t) => t.date === date).sort(inPlanOrder);
  const earlier = day.isToday ? carriedOver(tasks, today) : [];
  const elsewhere = data ? entriesOn(calendarEntries(data, day.settings, today), date).filter((e) => e.kind !== "today") : [];
  const now = day.isToday ? partOfHour(new Date().getHours()) : null;
  const next = { label: day.isToday ? "Tomorrow" : "Next day", to: addDays(date, 1) };
  return (
    <Card title={day.isToday ? "Today's plan" : "The plan"}>
      {earlier.length > 0 && (
        <div className="mb-5 rounded-2xl bg-raised px-3 py-2 sm:px-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-serif text-lg">Still open from before</h3>
            {earlier.length > 1 && <button className="link text-sm" onClick={() => saving(db.transaction("rw", db.plannerTasks, async () => { for (const t of earlier) await updateRecord("plannerTasks", t.id, { date: today }); }))}>Move all to today</button>}
          </div>
          <ul>{earlier.map((t) => <TaskRow key={t.id} task={t} goals={goals} today={today} onEdit={() => form.edit(t)} move={{ label: "Today", to: today }} />)}</ul>
        </div>
      )}
      <div className="space-y-4">
        {(Object.keys(PARTS) as Part[]).map((part) => {
          const list = mine.filter((t) => t.part === part);
          return (
            <div key={part}>
              <h3 className="flex items-center gap-2 font-serif text-lg">{PARTS[part]}{part === now && <span className="rounded-full bg-accent px-2.5 py-0.5 font-sans text-xs font-semibold text-accent-ink">Now</span>}</h3>
              {list.length ? <ul>{list.map((t) => <TaskRow key={t.id} task={t} goals={goals} today={today} onEdit={() => form.edit(t)} move={next} />)}</ul> : <p className="py-1 text-sm text-muted">Nothing planned.</p>}
            </div>
          );
        })}
      </div>
      <QuickAdd date={date} isToday={day.isToday} />
      {elsewhere.length > 0 && (
        <div className="mt-6 border-t border-line pt-4">
          <h3 className="font-serif text-lg">Also on this day</h3>
          <ul className="mt-1">
            {elsewhere.map((e) => (
              <li key={e.id}><Link href={hrefOf(e.kind === "personal" ? "calendar" : e.kind)} className="flex min-h-11 items-center justify-between gap-4 rounded-xl px-2 py-1.5 hover:bg-accent-soft">
                <span className="min-w-0 break-words">{e.time && `${e.time} `}{e.title}{e.done && <span className="text-muted"> (done)</span>}</span><span className="shrink-0 text-sm text-muted">{KINDS[e.kind]}</span>
              </Link></li>
            ))}
          </ul>
        </div>
      )}
      {form.form}
    </Card>
  );
}

function Affirmation({ day }: { day: Day }) {
  const saved = useRows("affirmations");
  // Kept as text, so saving a line or writing a new one never swaps the one on screen.
  const [chosen, choose] = useState<string | null>(null);
  const [own, setOwn] = useState("");
  const list = [...new Set([...AFFIRMATIONS, ...saved.map((a) => a.text)])];
  const line = chosen ?? affirmationFor(list, daysBetween("2000-01-01", day.date));
  const kept = saved.find((a) => a.text === line);
  return (
    <section aria-label="Affirmation" className="card p-5 sm:p-6">
      <p aria-live="polite" className="font-serif text-2xl leading-snug text-balance break-words text-accent italic">{line}</p>
      <div className="mt-4 flex flex-wrap gap-2">
        <button className="btn text-sm" onClick={() => choose(list[(list.indexOf(line) + 1) % list.length]!)}><RefreshCw size={16} aria-hidden /> Another</button>
        <button className="btn text-sm" aria-pressed={Boolean(kept)} onClick={() => saving(kept ? deleteRecord("affirmations", kept.id) : createRecord("affirmations", { text: line }))}><Heart size={16} aria-hidden fill={kept ? "currentColor" : "none"} /> {kept ? "Saved" : "Save"}</button>
      </div>
      <details className="mt-2">
        <summary className="min-h-11 content-center text-sm underline underline-offset-4">My own lines and favourites</summary>
        <form className="flex gap-2" onSubmit={(e) => {
          e.preventDefault();
          const text = own.trim();
          if (text && !saved.some((a) => a.text === text)) {
            choose(text);
            saving(createRecord("affirmations", { text }));
          }
          setOwn("");
        }}>
          <input className="field" aria-label="Write your own affirmation" placeholder="Write your own" maxLength={300} value={own} onChange={(e) => setOwn(e.target.value)} />
          <button className="btn px-3.5" aria-label="Add affirmation"><Plus size={18} aria-hidden /></button>
        </form>
        <ul className="mt-2">{saved.map((a) => <li key={a.id} className="flex items-center justify-between gap-3 border-b border-line py-1 last:border-b-0"><span className="min-w-0 break-words">{a.text}</span><button className="btn border-transparent bg-transparent px-3" aria-label={`Remove: ${a.text}`} onClick={() => saving(deleteRecord("affirmations", a.id))}><Trash2 size={16} aria-hidden /></button></li>)}</ul>
        {!saved.length && <p className="pt-2 text-sm text-muted">Lines you save or write appear here and take their turn above.</p>}
      </details>
    </section>
  );
}

const MOODS = [{ value: "hard", label: "Hard" }, { value: "low", label: "Low" }, { value: "okay", label: "Okay" }, { value: "good", label: "Good" }, { value: "great", label: "Great" }] as const;

function Feeling({ day, logs }: { day: Day; logs: Logs }) {
  const { date } = day;
  const log = logs.get(date);
  const energy = log?.energy ?? null;
  const save = (value: number) => saveDay(date, { energy: value });
  return (
    <Card title="How I am">
      <div className="flex items-baseline justify-between gap-4">
        <label htmlFor="energy">Energy</label>
        <span className="flex items-center gap-3">{energy !== null && <button className="text-sm text-muted underline underline-offset-4" aria-label="Clear energy" onClick={() => saveDay(date, { energy: null })}>Clear</button>}<span className={energy === null ? "text-muted" : "font-serif text-xl tabular-nums"}>{energy === null ? "Not set" : `${energy} of 10`}</span></span>
      </div>
      {/* Releasing on the middle counts as choosing 5, even though the handle didn't move. */}
      <input id="energy" type="range" min={1} max={10} className={`slider ${energy === null ? "opacity-60" : ""}`} value={energy ?? 5} aria-valuetext={energy === null ? "Not set" : `${energy} of 10`} onChange={(e) => save(e.target.valueAsNumber)} onPointerUp={(e) => save(e.currentTarget.valueAsNumber)} />
      <Row label="Sleep"><NumberInput key={date} label="Sleep" unit="hours" max={24} value={log?.sleepHours ?? null} onSave={(sleepHours) => saveDay(date, { sleepHours })} /></Row>
      <div className="py-3"><p className="mb-2">Mood</p><Choice label="Mood" options={MOODS} value={log?.mood ?? null} onChange={(mood) => saveDay(date, { mood })} /></div>
      <TextInput key={date} label="One line about today" value={log?.reflection ?? ""} onSave={(reflection) => saveDay(date, { reflection })} />
    </Card>
  );
}

function Journal({ day, logs, open }: { day: Day; logs: Logs; open: (date: DateStr) => void }) {
  const [search, setSearch] = useState("");
  const words = search.trim().toLowerCase();
  const entries = [...logs.values()].filter((l) => l.journal.trim() && l.date !== day.date).sort((a, b) => b.date.localeCompare(a.date));
  const shown = entries.filter((l) => l.journal.toLowerCase().includes(words));
  return (
    <Card title="Journal">
      <TextInput key={day.date} label="Only on this device. Saved as you write." rows={7} placeholder="What happened, what mattered, what I want to remember" value={logs.get(day.date)?.journal ?? ""} onSave={(journal) => saveDay(day.date, { journal })} />
      {entries.length > 0 && (
        <details className="mt-2">
          <summary className="min-h-11 content-center text-sm underline underline-offset-4">Earlier entries ({entries.length})</summary>
          <input type="search" className="field" aria-label="Search the journal" placeholder="Search" value={search} onChange={(e) => setSearch(e.target.value)} />
          <ul className="mt-2 max-h-96 overflow-y-auto">
            {shown.map((l) => <li key={l.date} className="border-b border-line py-1 last:border-b-0"><button className="w-full rounded-xl p-2 text-left hover:bg-accent-soft focus-visible:-outline-offset-3" onClick={() => open(l.date)}><span className="block font-serif text-lg">{formatDate(l.date, { weekday: "long", day: "numeric", month: "long" })}</span><span className="line-clamp-3 break-words whitespace-pre-wrap text-muted">{l.journal}</span></button></li>)}
          </ul>
          {!shown.length && <p className="py-2 text-muted">Nothing matches.</p>}
        </details>
      )}
    </Card>
  );
}

export function DayPage() {
  const base = useDay();
  const clock = useClock();
  const logs = useLogs();
  const tasks = useRows("plannerTasks");
  const goals = useRows("goals");
  const [chosen, setDate] = useState<DateStr | null>(null);
  if (!base) return <PageLoading />;
  const { settings, today, min } = base;
  const yearEnd = `${settings.year}-12-31`;
  // Any day of the year can be planned. Only days that have arrived can be recorded.
  const date = clampDate(chosen ?? today, min, yearEnd);
  const day: Day = { ...base, date, setDate, max: yearEnd, isToday: date === today };
  const recordable = date <= today;
  const mine = tasks.filter((t) => t.date === date);
  const done = mine.filter((t) => t.done).length;
  const habits = recordedHabits(day, logs);
  const share = (n: number, of: number) => (of ? n / of : 0);

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="font-serif text-2xl">{formatDate(date, { weekday: "long" })}</p>
          <h1 className="text-accent italic sm:text-6xl">{formatDate(date, { month: "long" })} {Number(date.slice(8))}</h1>
          <p className="mt-2 text-muted">{day.isToday ? `${clock}, ${mine.length ? `${done} of ${mine.length} tasks done` : "nothing planned yet"}` : `${relativeDay(today, date)[0]!.toUpperCase()}${relativeDay(today, date).slice(1)}`}</p>
        </div>
        <div className="flex items-center gap-2">
          <button className="btn px-2.5" aria-label="Previous day" disabled={date <= min} onClick={() => setDate(addDays(date, -1))}><ChevronLeft size={20} aria-hidden /></button>
          <input type="date" className="field w-40!" aria-label="Day" value={date} min={min} max={yearEnd} onChange={(e) => e.target.value && setDate(e.target.value)} />
          <button className="btn px-2.5" aria-label="Next day" disabled={date >= yearEnd} onClick={() => setDate(addDays(date, 1))}><ChevronRight size={20} aria-hidden /></button>
          {!day.isToday && base.open && today <= yearEnd && <button className="btn px-4" onClick={() => setDate(null)}>Today</button>}
        </div>
      </header>

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
        <div className="space-y-6 max-lg:contents">
          <Affirmation key={date} day={day} />
          {recordable && <div className="space-y-6 max-lg:order-2">
            <Feeling day={day} logs={logs} />
            <Journal day={day} logs={logs} open={(d) => { setDate(d); scrollTo({ top: 0 }); }} />
          </div>}
        </div>
        <div className="space-y-6 max-lg:order-1">
          <Card title={day.isToday ? "Today so far" : "This day"}>
            <div className="flex flex-wrap gap-x-10 gap-y-4">
              <p className="flex items-center gap-4"><Ring value={share(done, mine.length)} label={`${done} of ${mine.length} tasks done`}>{done}/{mine.length}</Ring><span>Tasks done</span></p>
              {recordable && <p className="flex items-center gap-4"><Ring value={share(habits.recorded, habits.total)} label={`${habits.recorded} of ${habits.total} habits recorded`}>{habits.recorded}/{habits.total}</Ring><span>Habits recorded</span></p>}
            </div>
          </Card>
          <Plan day={day} tasks={tasks} goals={goals} />
        </div>
      </div>

      <section aria-labelledby="habits" className="pt-4">
        <h2 id="habits" className="text-3xl sm:text-3xl">Habits</h2>
        <div className="mt-1 mb-4 text-muted">{recordable ? "Tap once to record, again to clear. A blank stays blank." : base.open ? "Habits open when this day arrives." : <NotStarted year={settings.year} />}</div>
        {recordable && <HabitBoard day={day} logs={logs} />}
      </section>
    </div>
  );
}
