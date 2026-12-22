"use client";

import { Plus } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { ItemsEditor } from "@/components/items-editor";
import { RecordRow, useRecordForm, type FormSpec } from "@/components/record-form";
import { AreaHead, Card, DayNav, HabitRow, NotStarted, NumberInput, PageLoading, Progress, Row, saveDay } from "@/components/ui";
import { formatDate } from "@/lib/dates";
import { updateRecord } from "@/lib/db";
import { useDay, useLogs, useRows, type Day } from "@/lib/hooks";
import { reportError } from "@/lib/notify";
import type { Rec } from "@/lib/schema";
import { countCompleted, pace, weekDates, type Logs } from "@/lib/stats";
import { HabitReport } from "./habit-report";

type Exercise = Rec<"gymSessions">["exercises"][number];

/** Sessions may be planned ahead, but can't be completed before they happen. */
export const checkSession = (day: Day, noun: string) => (draft: Record<string, unknown>) => {
  const date = String(draft.date ?? "");
  return {
    date: date && !date.startsWith(`${day.settings.year}-`) ? `Choose a date in ${day.settings.year}` : undefined,
    completed: draft.completed && date > day.today ? `A future ${noun} can't be completed yet` : undefined,
  };
};

const gymSpec = (day: Day): FormSpec<"gymSessions"> => ({
  table: "gymSessions",
  noun: "gym session",
  check: (draft) => ({
    ...checkSession(day, "session")(draft),
    exercises: ((draft.exercises as Exercise[] | undefined) ?? []).some((e) => !e.name.trim()) ? "Every exercise needs a name" : undefined,
  }),
  fields: [
    { key: "workout", label: "Workout or muscle groups", type: "text" },
    { key: "date", label: "Date", type: "date", required: true },
    { key: "minutes", label: "Minutes", type: "number" },
    { key: "completed", label: "Completed", type: "checkbox" },
    { key: "exercises", label: "Exercises", type: "custom", render: (value, onChange) => (
      <ItemsEditor noun="exercise" value={value} onChange={onChange} blank={() => ({ id: crypto.randomUUID(), name: "", sets: null, reps: null, weight: null })}
        columns={[{ key: "name", label: "Exercise", wide: true }, { key: "sets", label: "Sets", type: "number" }, { key: "reps", label: "Reps", type: "number" }, { key: "weight", label: "Weight", type: "number" }]} />
    ) },
    { key: "notes", label: "Notes", type: "textarea" },
  ],
});

const runSpec = (day: Day): FormSpec<"runs"> => ({
  table: "runs",
  noun: "run",
  check: checkSession(day, "run"),
  fields: [
    { key: "date", label: "Date", type: "date", required: true },
    { key: "distanceKm", label: "Distance (km)", type: "number" },
    { key: "minutes", label: "Duration (minutes)", type: "number", hint: "Pace is calculated from distance and duration." },
    { key: "completed", label: "Completed", type: "checkbox" },
    { key: "route", label: "Route", type: "text" },
    { key: "notes", label: "Notes", type: "textarea" },
  ],
});

const joined = (parts: (string | null | false)[]) => parts.filter(Boolean).join(", ");
const gymDetail = (s: Rec<"gymSessions">) => joined([s.minutes !== null && `${s.minutes} min`, s.exercises.length > 0 && `${s.exercises.length} ${s.exercises.length === 1 ? "exercise" : "exercises"}`, !s.completed && "Planned"]);
const runDetail = (r: Rec<"runs">) => joined([r.minutes !== null && `${r.minutes} min`, pace(r.distanceKm, r.minutes), r.route, !r.completed && "Planned"]);
const runTitle = (r: Rec<"runs">) => (r.distanceKm ? `${r.distanceKm} km run` : "Run");

/** Sessions on the selected day, for the check-in. */
export function DayMovement({ day }: { day: Day }) {
  const sessions = useRows("gymSessions").filter((s) => s.date === day.date);
  const runs = useRows("runs").filter((r) => r.date === day.date);
  const gym = useRecordForm(gymSpec(day));
  const run = useRecordForm(runSpec(day));
  const tick = (table: "gymSessions" | "runs", r: { id: string; completed: boolean }, name: string) => (
    <label className="grid size-11 shrink-0 cursor-pointer place-items-center"><input type="checkbox" className="check" aria-label={`${name}: completed`} checked={r.completed} onChange={(e) => void updateRecord(table, r.id, { completed: e.target.checked }).catch(reportError)} /></label>
  );
  return (
    <div>
      <ul>
        {sessions.map((s) => <RecordRow key={s.id} title={s.workout || "Gym session"} detail={gymDetail(s)} onEdit={() => gym.edit(s)} lead={tick("gymSessions", s, s.workout || "Gym session")} />)}
        {runs.map((r) => <RecordRow key={r.id} title={runTitle(r)} detail={runDetail(r)} onEdit={() => run.edit(r)} lead={tick("runs", r, runTitle(r))} />)}
      </ul>
      <div className="flex flex-wrap gap-2 py-2">
        <button className="btn" onClick={() => gym.add({ date: day.date, completed: true })}><Plus size={18} aria-hidden /> Gym session</button>
        <button className="btn" onClick={() => run.add({ date: day.date, completed: true })}><Plus size={18} aria-hidden /> Run</button>
      </div>
      {gym.form}{run.form}
    </div>
  );
}

export function WeekFitness({ day }: { day: Day }) {
  const { settings } = day;
  const week = weekDates(day.date, settings.weekStart);
  const gym = countCompleted(useRows("gymSessions"), week);
  const runs = countCompleted(useRows("runs"), week);
  return (
    <div className="space-y-5">
      <Progress label="Runs" value={runs} max={settings.runWeeklyTarget} text={`${runs}/${settings.runWeeklyTarget}`} />
      {settings.gymWeeklyTarget ? <Progress label="Gym sessions" value={gym} max={settings.gymWeeklyTarget} text={`${gym}/${settings.gymWeeklyTarget}`} /> : (
        <p className="flex justify-between gap-4"><span>Gym sessions <Link href="/settings/#gymWeeklyTarget" className="text-sm text-muted link">Set a weekly target</Link></span><span className="font-medium">{gym}</span></p>
      )}
      <p className="text-sm text-muted">{formatDate(week[0]!, { day: "numeric", month: "short" })} to {formatDate(week[6]!, { day: "numeric", month: "short" })}</p>
    </div>
  );
}

export function CreatineRow({ day, logs, withAmount }: { day: Day; logs: Logs; withAmount?: boolean }) {
  const log = logs.get(day.date);
  return (
    <>
      <HabitRow label="Creatine" value={log?.creatine ?? null} onChange={(creatine) => saveDay(day.date, (l) => ({ creatine, creatineAmount: creatine ? l.creatineAmount : null }))} />
      {withAmount && log?.creatine && (
        <Row label="Amount" hint="Optional">
          <NumberInput key={day.date} label="Creatine amount" unit={day.settings.creatineUnit} value={log.creatineAmount} onSave={(creatineAmount) => saveDay(day.date, { creatineAmount })} />
        </Row>
      )}
    </>
  );
}

function SessionList<R extends { id: string; date: string }>({ rows, empty, children }: { rows: R[]; empty: string; children: (row: R) => React.ReactNode }) {
  const [all, setAll] = useState(false);
  const sorted = [...rows].sort((a, b) => (a.date > b.date ? -1 : 1));
  if (!sorted.length) return <p className="text-muted">{empty}</p>;
  return (
    <>
      <ul>{(all ? sorted : sorted.slice(0, 8)).map(children)}</ul>
      {sorted.length > 8 && <button className="btn mt-3" onClick={() => setAll(!all)}>{all ? "Show fewer" : `Show all ${sorted.length}`}</button>}
    </>
  );
}

export function FitnessPage() {
  const day = useDay();
  if (!day) return <PageLoading />;
  return <FitnessContent day={day} />;
}

function FitnessContent({ day }: { day: Day }) {
  const logs = useLogs();
  const inYear = (r: { date: string }) => r.date.startsWith(`${day.settings.year}-`);
  const sessions = useRows("gymSessions").filter(inYear);
  const runs = useRows("runs").filter(inYear);
  const gym = useRecordForm(gymSpec(day));
  const run = useRecordForm(runSpec(day));
  const fresh = { date: day.date, completed: day.open };
  return (
    <div className="space-y-6">
      <AreaHead area="health">Gym, runs and creatine.</AreaHead>
      <div className="grid items-start gap-6 lg:grid-cols-2">
        <Card title="Week"><WeekFitness day={day} /></Card>
        {day.open ? (
          <Card title={formatDate(day.date, { weekday: "long", day: "numeric", month: "long" })}>
            <DayNav day={day} />
            <div className="mt-3"><CreatineRow day={day} logs={logs} withAmount /></div>
          </Card>
        ) : <NotStarted year={day.settings.year} />}
        <Card title="Gym sessions" action={<button className="btn" onClick={() => gym.add(fresh)}><Plus size={18} aria-hidden /> Add session</button>}>
          <SessionList rows={sessions} empty="No gym sessions yet.">
            {(s) => (
              <RecordRow key={s.id} title={s.workout || "Gym session"} detail={joined([formatDate(s.date), gymDetail(s)])} onEdit={() => gym.edit(s)}>
                {s.exercises.length > 0 && (
                  <ul className="mt-1 text-sm text-muted">
                    {s.exercises.map((e) => <li key={e.id}>{joined([e.name, e.sets !== null && `${e.sets} sets`, e.reps !== null && `${e.reps} reps`, e.weight !== null && `weight ${e.weight}`])}</li>)}
                  </ul>
                )}
              </RecordRow>
            )}
          </SessionList>
        </Card>
        <Card title="Runs" action={<button className="btn" onClick={() => run.add(fresh)}><Plus size={18} aria-hidden /> Add run</button>}>
          <SessionList rows={runs} empty="No runs yet.">
            {(r) => <RecordRow key={r.id} title={runTitle(r)} detail={joined([formatDate(r.date), runDetail(r)])} onEdit={() => run.edit(r)} />}
          </SessionList>
        </Card>
      </div>
      <HabitReport title="Creatine" day={day} logs={logs} pick={(l) => l.creatine} />
      {gym.form}{run.form}
    </div>
  );
}
