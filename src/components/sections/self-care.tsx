"use client";

import { Plus } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { MonthCalendar } from "@/components/month-calendar";
import { RecordRow, useRecordForm, type FormSpec } from "@/components/record-form";
import { Card, DayNav, HabitRow, MonthNav, NotStarted, PageLoading, saveDay, SummaryLine } from "@/components/ui";
import { daysBetween, formatDate, monthDates, monthOf } from "@/lib/dates";
import { useDay, useLogs, useRows, type Day } from "@/lib/hooks";
import type { Rec } from "@/lib/schema";
import { activeSteps, dentalStatus, habitSummary, type Logs } from "@/lib/stats";

export function SelfCareRows({ day, logs }: { day: Day; logs: Logs }) {
  const log = logs.get(day.date);
  return activeSteps(day.settings).map((step) => (
    <HabitRow
      key={step.id}
      label={step.label}
      value={log?.selfCare[step.id] ?? null}
      onChange={(done) => saveDay(day.date, (l) => {
        const { [step.id]: _old, ...rest } = l.selfCare;
        return { selfCare: done === null ? rest : { ...rest, [step.id]: done } };
      })}
    />
  ));
}

const dentalSpec = (day: Day): FormSpec<"dentalAppointments"> => ({
  table: "dentalAppointments",
  noun: "dental cleaning",
  check: (d) => ({ completed: d.completed && String(d.date ?? "") > day.today ? "A future cleaning can't be completed yet" : undefined }),
  fields: [
    { key: "date", label: "Date", type: "date", required: true },
    { key: "completed", label: "This cleaning is done", type: "checkbox" },
    { key: "provider", label: "Dentist or clinic", type: "text" },
    { key: "notes", label: "Notes", type: "textarea" },
  ],
});

const inDays = (n: number) => (n === 0 ? "today" : n > 0 ? `in ${n} ${n === 1 ? "day" : "days"}` : `${-n} ${n === -1 ? "day" : "days"} ago`);

export function DentalSummary({ day }: { day: Day }) {
  const { settings, today } = day;
  const { last, next, due, daysToDue } = dentalStatus(useRows("dentalAppointments"), settings.dentalIntervalMonths, today);
  if (!last && !next) return <p className="text-muted">Add your last cleaning to see when the next is due.</p>;
  return (
    <div className="space-y-2">
      {due && daysToDue !== null && (
        <p><span className="block text-2xl font-bold tracking-tight">Due {inDays(daysToDue)}</span><span className="text-muted">{formatDate(due)}, {settings.dentalIntervalMonths} months after your last cleaning</span></p>
      )}
      {next && <p>Appointment you added: {formatDate(next.date)}, {inDays(daysBetween(today, next.date))}.</p>}
    </div>
  );
}

export function SelfCarePage() {
  const day = useDay();
  if (!day) return <PageLoading />;
  return <SelfCareContent day={day} />;
}

function SelfCareContent({ day }: { day: Day }) {
  const logs = useLogs();
  const cleanings = useRows("dentalAppointments").sort((a, b) => (a.date > b.date ? -1 : 1));
  const form = useRecordForm(dentalSpec(day));
  const [chosen, setMonth] = useState<string | null>(null);
  const { settings, date, today } = day;
  const month = chosen?.startsWith(`${settings.year}-`) ? chosen : monthOf(date);
  const dates = monthDates(month);
  // Hidden steps still show in months where they were recorded.
  const steps = settings.selfCareSteps.filter((s) => !s.archived || dates.some((d) => logs.get(d)?.selfCare[s.id] !== undefined));
  const detail = (c: Rec<"dentalAppointments">) => [c.completed ? "Done" : c.date >= today ? "Planned" : "Not marked as done", c.provider, c.notes].filter(Boolean).join(", ");
  return (
    <div className="space-y-6">
      <h1>Self-care</h1>
      {!day.open ? <NotStarted year={settings.year} /> : (
        <Card title={formatDate(date, { weekday: "long", day: "numeric", month: "long" })} action={<DayNav day={day} />}>
          <SelfCareRows day={day} logs={logs} />
          <p className="pt-3 text-sm"><Link href="/settings/#selfCareSteps" className="underline underline-offset-4">Change these steps</Link></p>
        </Card>
      )}
      <Card title="Month" action={<MonthNav month={month} setMonth={setMonth} year={settings.year} />}>
        <div className="grid gap-6 lg:grid-cols-2">
          <div>
            <MonthCalendar month={month} day={day} mark={(d) => {
              const values = Object.values(logs.get(d)?.selfCare ?? {});
              if (!values.length) return { node: <span className="size-1 rounded-full bg-field" />, text: "not recorded" };
              const done = values.filter(Boolean).length;
              return { node: <span className="text-sm font-semibold tabular-nums">{done}/{values.length}</span>, text: `${done} of ${values.length} recorded steps done` };
            }} />
            <p className="mt-3 text-sm text-muted">Steps done out of steps recorded. A dot means nothing was recorded.</p>
          </div>
          <div>{steps.map((s) => <SummaryLine key={s.id} label={s.label} summary={habitSummary(logs, dates, today, (l) => l.selfCare[s.id] ?? null)} />)}</div>
        </div>
      </Card>
      <Card title="Dental cleaning" action={<button className="btn" onClick={() => form.add({ date: today, completed: false })}><Plus size={18} aria-hidden /> Add cleaning</button>}>
        <DentalSummary day={day} />
        <ul className="mt-3">{cleanings.map((c) => <RecordRow key={c.id} title={formatDate(c.date)} detail={detail(c)} onEdit={() => form.edit(c)} />)}</ul>
        <p className="mt-3 text-sm text-muted">This is a reminder only. It doesn&apos;t book anything.</p>
        {form.form}
      </Card>
    </div>
  );
}
