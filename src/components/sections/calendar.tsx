"use client";

import { ChevronLeft, ChevronRight, Plus } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { habitMark } from "@/components/month-calendar";
import { useRecordForm, type FormSpec } from "@/components/record-form";
import { Card, PageLoading } from "@/components/ui";
import type { BackupData } from "@/lib/backup";
import { calendarEntries, entriesOn, KINDS, type Entry, type Kind } from "@/lib/calendar";
import { addDays, addMonths, daysBetween, formatDate, monthDates, monthOf, startOfWeek, type DateStr } from "@/lib/dates";
import { useAllRows, useDay, type Day } from "@/lib/hooks";
import { habits, shortDate, type Habit } from "@/lib/reports";
import { hrefOf } from "@/lib/sections";
import { weekDates, type Logs } from "@/lib/stats";
import { Review, type Period } from "./review";

const eventSpec: FormSpec<"calendarEvents"> = {
  table: "calendarEvents",
  noun: "event",
  check: (d) => ({ endDate: d.date && d.endDate && String(d.endDate) < String(d.date) ? "This is before the first day" : undefined }),
  fields: [
    { key: "title", label: "Event", type: "text", required: true },
    { key: "date", label: "Date", type: "date", required: true },
    { key: "endDate", label: "Last day", type: "date", hint: "Only for events over several days." },
    {
      key: "time", label: "Time", type: "custom", hint: "Optional.",
      render: (value, onChange) => <input type="time" className="field w-40!" aria-label="Time" value={String(value ?? "")} onChange={(e) => onChange(e.target.value)} />,
    },
    { key: "notes", label: "Notes", type: "textarea" },
  ],
};

function EntryRow({ entry, onEdit }: { entry: Entry; onEdit: (entry: Entry) => void }) {
  const detail = [KINDS[entry.kind], entry.time, entry.detail, entry.end !== entry.date && `until ${shortDate(entry.end)}`].filter(Boolean).join(", ");
  return (
    <li className="flex items-start justify-between gap-4 border-b border-line py-2.5 last:border-b-0">
      <div className="min-w-0">
        <p className="font-medium break-words">{entry.title}{entry.done && <span className="font-normal text-muted"> (done)</span>}</p>
        <p className="line-clamp-3 text-sm break-words text-muted">{detail}</p>
      </div>
      {entry.event ? <button className="btn shrink-0 px-3 text-sm" aria-label={`Edit ${entry.title}`} onClick={() => onEdit(entry)}>Edit</button> : (
        <Link href={hrefOf(entry.kind)} className="btn shrink-0 px-3 text-sm" aria-label={`Open ${entry.title} in ${KINDS[entry.kind]}`}>Open</Link>
      )}
    </li>
  );
}

type View = "day" | "week" | "month";

function CalendarView({ day, data, logs }: { day: Day; data: BackupData; logs: Logs }) {
  const { settings, today } = day;
  const [view, setView] = useState<View>("month");
  const [chosen, setDate] = useState<DateStr | null>(null);
  const [hidden, setHidden] = useState<Kind[]>([]);
  const [overlayId, setOverlay] = useState("");
  const form = useRecordForm(eventSpec);
  const date = chosen ?? today;
  const entries = calendarEntries(data, settings, today).filter((e) => !hidden.includes(e.kind));
  const overlay = habits(settings).find((h) => h.id === overlayId);
  const week = weekDates(date, settings.weekStart);
  const move = (by: number) => setDate(view === "day" ? addDays(date, by) : view === "week" ? addDays(date, by * 7) : addMonths(date, by));
  const heading = view === "day" ? formatDate(date, { weekday: "short", day: "numeric", month: "long", year: "numeric" })
    : view === "week" ? `${shortDate(week[0]!)} to ${formatDate(week[6]!, { day: "numeric", month: "short", year: "numeric" })}`
    : formatDate(date, { month: "long", year: "numeric" });
  const edit = (entry: Entry) => entry.event && form.edit(entry.event);

  const agenda = (d: DateStr) => {
    const list = entriesOn(entries, d);
    return list.length ? <ul>{list.map((e) => <EntryRow key={e.id} entry={e} onEdit={edit} />)}</ul> : <p className="py-1 text-muted">Nothing planned.</p>;
  };
  const markOf = (d: DateStr) => {
    if (!overlay || d > today || !d.startsWith(`${settings.year}-`)) return null;
    const log = logs.get(d);
    return habitMark(log ? overlay.pick(log) : null);
  };

  return (
    <div className="space-y-6">
      <Card title="Calendar" action={<button className="btn" onClick={() => form.add({ date })}><Plus size={18} aria-hidden /> Add event</button>}>
        <div className="flex flex-wrap items-center gap-2">
          <select className="field w-auto!" aria-label="Calendar view" value={view} onChange={(e) => setView(e.target.value as View)}>
            <option value="day">Day</option><option value="week">Week</option><option value="month">Month</option>
          </select>
          <button className="btn px-2.5" aria-label={`Previous ${view}`} onClick={() => move(-1)}><ChevronLeft size={20} aria-hidden /></button>
          <button className="btn px-2.5" aria-label={`Next ${view}`} onClick={() => move(1)}><ChevronRight size={20} aria-hidden /></button>
          {date !== today && <button className="btn px-3" onClick={() => setDate(null)}>Today</button>}
          <p aria-live="polite" className="font-medium">{heading}</p>
        </div>
        <details className="mt-2">
          <summary className="min-h-11 content-center text-sm underline underline-offset-4">Choose what to show</summary>
          <fieldset className="flex flex-wrap gap-x-5">
            <legend className="sr-only">Show on the calendar</legend>
            {(Object.keys(KINDS) as Kind[]).map((kind) => (
              <label key={kind} className="flex min-h-11 cursor-pointer items-center gap-2">
                <input type="checkbox" className="size-5 accent-accent" checked={!hidden.includes(kind)} onChange={(e) => setHidden(e.target.checked ? hidden.filter((k) => k !== kind) : [...hidden, kind])} />
                {KINDS[kind]}
              </label>
            ))}
          </fieldset>
          <label className="mt-1 mb-2 flex flex-wrap items-center gap-2">
            Habit overlay
            <select className="field w-auto!" value={overlay?.id ?? ""} onChange={(e) => setOverlay(e.target.value)}>
              <option value="">None</option>
              {habits(settings).map((h) => <option key={h.id} value={h.id}>{h.label}</option>)}
            </select>
          </label>
        </details>

        {overlay && <OverlayKey habit={overlay} />}
        {view === "month" && <MonthGrid date={date} setDate={setDate} entries={entries} weekStart={settings.weekStart} today={today} markOf={markOf} />}
        {view === "week" && (
          <ol className="mt-3">
            {week.map((d) => (
              <li key={d} className="border-t border-line py-3">
                <h3 className="flex items-center gap-2 font-semibold">{formatDate(d, { weekday: "long", day: "numeric", month: "long" })}{d === today && " (today)"}<OverlayMark mark={markOf(d)} /></h3>
                {agenda(d)}
              </li>
            ))}
          </ol>
        )}
        {view === "day" && <div className="mt-3 border-t border-line pt-3"><OverlayMark mark={markOf(date)} />{agenda(date)}</div>}
      </Card>
      {view === "month" && <Card title={formatDate(date, { weekday: "long", day: "numeric", month: "long" })}>{agenda(date)}</Card>}
      {form.form}
    </div>
  );
}

type Mark = ReturnType<typeof habitMark> | null;
const OverlayMark = ({ mark }: { mark: Mark }) => mark && <span className="inline-flex"><span aria-hidden className="grid size-4 place-items-center">{mark.node}</span><span className="sr-only">{mark.text}</span></span>;

function OverlayKey({ habit }: { habit: Habit }) {
  return (
    <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-sm text-muted">
      <span className="font-medium text-ink">{habit.label}</span>
      {([true, false, null] as const).map((v) => { const { node, text } = habitMark(v); return <span key={text} className="flex items-center gap-2"><span aria-hidden className="grid w-4 place-items-center">{node}</span>{text[0]!.toUpperCase() + text.slice(1)}</span>; })}
    </div>
  );
}

function MonthGrid({ date, setDate, entries, weekStart, today, markOf }: {
  date: DateStr; setDate: (d: DateStr) => void; entries: Entry[]; weekStart: number; today: DateStr; markOf: (d: DateStr) => Mark;
}) {
  const dates = monthDates(monthOf(date));
  const first = startOfWeek(dates[0]!, weekStart);
  return (
    <div className="mt-3">
      <div aria-hidden className="grid grid-cols-7 text-center text-sm text-muted">
        {Array.from({ length: 7 }, (_, i) => <span key={i}>{formatDate(addDays(first, i), { weekday: "short" })}</span>)}
      </div>
      <div className="mt-1 grid grid-cols-7 gap-1">
        {dates.map((d, i) => {
          const list = entriesOn(entries, d);
          const mark = markOf(d);
          return (
            <button
              key={d}
              type="button"
              aria-pressed={d === date}
              aria-label={`${formatDate(d, { weekday: "long", day: "numeric", month: "long" })}${d === today ? ", today" : ""}: ${list.length ? list.map((e) => e.title).join(", ") : "nothing planned"}${mark ? `. ${mark.text}` : ""}`}
              onClick={() => setDate(d)}
              style={i === 0 ? { gridColumnStart: daysBetween(first, d) + 1 } : undefined}
              className={`flex min-h-14 min-w-0 flex-col rounded-lg border p-1 text-left text-xs hover:bg-accent-soft sm:min-h-24 ${d === date ? "border-accent bg-accent-soft" : "border-line"}`}
            >
              <span className="flex w-full items-center justify-between">
                <span className={`tabular-nums ${d === today ? "font-bold underline decoration-2 underline-offset-2" : "text-muted"}`}>{i + 1}</span>
                <span aria-hidden>{mark?.node}</span>
              </span>
              {list.length > 0 && <span aria-hidden className="w-full text-center text-base font-semibold sm:hidden">{list.length}</span>}
              {list.slice(0, list.length > 3 ? 2 : 3).map((e) => <span key={e.id} aria-hidden className={`hidden w-full truncate sm:block ${e.done ? "text-muted" : ""}`}>{e.title}</span>)}
              {list.length > 3 && <span aria-hidden className="hidden text-muted sm:block">{list.length - 2} more</span>}
            </button>
          );
        })}
      </div>
    </div>
  );
}

const PAGES = { calendar: "Calendar", week: "Weekly review", month: "Monthly review", year: "Yearly review" } as const;

export function CalendarPage() {
  const day = useDay();
  const data = useAllRows();
  const [page, setPage] = useState<"calendar" | Period>("calendar");
  if (!day || !data) return <PageLoading />;
  const logs: Logs = new Map(data.dailyLogs.map((l) => [l.date, l]));
  return (
    <div className="space-y-6">
      <h1>Calendar &amp; Reports</h1>
      <div role="group" aria-label="View" className="grid grid-cols-2 gap-2 sm:flex">
        {(Object.keys(PAGES) as (keyof typeof PAGES)[]).map((p) => (
          <button key={p} className={`btn ${p === page ? "btn-primary" : ""}`} aria-pressed={p === page} onClick={() => setPage(p)}>{PAGES[p]}</button>
        ))}
      </div>
      {page === "calendar" ? <CalendarView day={day} data={data} logs={logs} /> : <Review key={page} period={page} day={day} data={data} logs={logs} />}
    </div>
  );
}
