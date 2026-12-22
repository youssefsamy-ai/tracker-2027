"use client";

import { ChevronLeft, ChevronRight, Plus } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { ExternalLink, ItemsEditor, LinkList, linksField } from "@/components/items-editor";
import { RecordRow, useRecordForm, type FormSpec } from "@/components/record-form";
import { Card, PageLoading } from "@/components/ui";
import { addDays, addMonths, daysBetween, formatDate, monthDates, monthOf, relativeDay, startOfWeek, type DateStr, type MonthStr } from "@/lib/dates";
import { createRecord, updateRecord } from "@/lib/db";
import { useDay, useRows, type Day } from "@/lib/hooks";
import { reportError } from "@/lib/notify";
import {
  deadlineText, filterOpportunities, OPPORTUNITY_STATUS, OPPORTUNITY_TYPES, setApplied, SORTS, upcomingDeadlines, VIEWS,
  type Filters, type Opportunity,
} from "@/lib/opportunities";
import { PRIORITY } from "./academics";

const options = (labels: Record<string, string>) => Object.entries(labels).map(([value, label]) => ({ value, label }));
const FORMAT = { online: "Online", inPerson: "In person", hybrid: "Hybrid" };
const joined = (parts: (string | null | false)[]) => parts.filter(Boolean).join(", ");

const spec = (today: DateStr): FormSpec<"opportunities"> => ({
  table: "opportunities",
  noun: "opportunity",
  deleteNote: "Linked experience and learning records stay, without the link.",
  check: (d) => ({
    interviewDates: ((d.interviewDates as string[] | undefined) ?? []).some((date) => !date) ? "Fill in or remove the empty date" : undefined,
  }),
  save: (id, values) => {
    const v = values as Partial<Opportunity>;
    const next: Partial<Opportunity> = {
      ...v,
      // Only the name is required, so a fixed date left empty is simply not known yet.
      deadlineKind: v.deadlineKind === "date" && !v.deadline ? "unknown" : v.deadlineKind,
      deadline: v.deadlineKind === "date" ? v.deadline : null,
      appliedDate: v.appliedDate ?? (v.status === "applied" ? today : null),
    };
    return id ? updateRecord("opportunities", id, next) : createRecord("opportunities", next);
  },
  fields: [
    { key: "name", label: "Name", type: "text", required: true },
    { key: "organization", label: "Organization", type: "text" },
    { key: "type", label: "Type", type: "select", options: options(OPPORTUNITY_TYPES) },
    { key: "deadlineKind", label: "Deadline type", type: "select", options: [{ value: "date", label: "Fixed date" }, { value: "rolling", label: "Rolling" }, { value: "unknown", label: "Not known" }] },
    { key: "deadline", label: "Application deadline", type: "date", hint: "Used with a fixed date." },
    { key: "url", label: "Official link", type: "text" },
    { key: "priority", label: "Priority", type: "select", emptyLabel: "Not set", options: PRIORITY },
    { key: "status", label: "Application status", type: "select", options: options(OPPORTUNITY_STATUS) },
    { key: "appliedDate", label: "Date applied", type: "date", hint: "Left empty, today is used when the status is Applied." },
    { key: "description", label: "Short description", type: "textarea", more: true },
    { key: "format", label: "Format", type: "select", emptyLabel: "Not set", options: options(FORMAT), more: true },
    { key: "location", label: "Location", type: "text", more: true },
    { key: "openingDate", label: "Opens on", type: "date", more: true },
    { key: "deadlineTimeZone", label: "Deadline time and time zone", type: "text", hint: "A note for you, such as 23:59 UTC.", more: true },
    { key: "eligibility", label: "Eligibility", type: "textarea", more: true },
    { key: "requirements", label: "Required documents", type: "textarea", more: true },
    { key: "benefits", label: "Skills or benefits", type: "textarea", more: true },
    {
      key: "interviewDates", label: "Interview dates", type: "custom", more: true,
      render: (value, onChange) => (
        <ItemsEditor noun="interview date" columns={[{ key: "date", label: "Date", type: "date", wide: true }]} blank={() => ({ date: "" })}
          value={((value as string[] | undefined) ?? []).map((date) => ({ date }))} onChange={(items) => onChange((items as { date: string }[]).map((i) => i.date))} />
      ),
    },
    { key: "nextSteps", label: "Next steps", type: "textarea", more: true },
    { key: "contact", label: "Contact person", type: "text", more: true },
    { key: "followUpDate", label: "Follow up on", type: "date", more: true },
    { ...linksField("documents", "Document links"), hint: "Links only. Files are never uploaded.", more: true },
    { key: "notes", label: "Personal notes", type: "textarea", more: true },
    { key: "archived", label: "Archived (no longer relevant)", type: "checkbox", more: true },
  ],
});

/** Every date with a deadline, for any month. The names also appear in the list below it. */
function DeadlineCalendar({ month, setMonth, list, today, weekStart }: { month: MonthStr; setMonth: (m: MonthStr) => void; list: Opportunity[]; today: DateStr; weekStart: number }) {
  const dates = monthDates(month);
  const first = startOfWeek(dates[0]!, weekStart);
  const move = (by: number) => setMonth(monthOf(addMonths(`${month}-01`, by)));
  return (
    <Card title="Deadline calendar">
      <div className="mb-3 flex items-center gap-2">
        <button className="btn px-2.5" aria-label="Previous month" onClick={() => move(-1)}><ChevronLeft size={20} aria-hidden /></button>
        <p aria-live="polite" className="min-w-36 text-center font-medium">{formatDate(`${month}-01`, { month: "long", year: "numeric" })}</p>
        <button className="btn px-2.5" aria-label="Next month" onClick={() => move(1)}><ChevronRight size={20} aria-hidden /></button>
      </div>
      <div aria-hidden className="grid grid-cols-7 text-center text-sm text-muted">
        {Array.from({ length: 7 }, (_, i) => <span key={i}>{formatDate(addDays(first, i), { weekday: "short" })}</span>)}
      </div>
      <ol className="mt-1 grid grid-cols-7 gap-1">
        {dates.map((date, i) => {
          const due = list.filter((o) => o.deadline === date);
          return (
            <li key={date} style={i === 0 ? { gridColumnStart: daysBetween(first, date) + 1 } : undefined}
              className={`min-h-13 min-w-0 rounded-lg border p-1 text-xs ${date === today ? "border-accent" : "border-transparent"} ${due.length ? "bg-accent-soft" : "text-muted"}`}>
              <span className="tabular-nums">{i + 1}{date === today && <span className="sr-only"> (today)</span>}</span>
              {due.length > 0 && <span aria-hidden className="block text-center text-base font-semibold sm:hidden">{due.length}</span>}
              {due.map((o) => <span key={o.id} className="sr-only sm:not-sr-only sm:block sm:truncate" title={o.name}>{o.name}</span>)}
            </li>
          );
        })}
      </ol>
    </Card>
  );
}

const START: Filters = { view: "all", sort: "deadline", search: "", type: "", status: "", priority: "" };

function Details({ o, today }: { o: Opportunity; today: DateStr }) {
  const rows = ([
    ["Description", o.description], ["Location", o.location], ["Opens", o.openingDate && formatDate(o.openingDate)], ["Eligibility", o.eligibility],
    ["Required documents", o.requirements], ["Skills or benefits", o.benefits],
    ["Interviews", o.interviewDates.map((d) => `${formatDate(d)} (${relativeDay(today, d)})`).join(", ")], ["Contact", o.contact], ["Notes", o.notes],
  ] as const).filter(([, value]) => value);
  if (!rows.length && !o.documents.length) return null;
  return (
    <details>
      <summary className="min-h-11 content-center text-sm underline underline-offset-4">Details</summary>
      <dl className="space-y-2 pb-2 text-sm">
        {rows.map(([label, value]) => <div key={label}><dt className="text-muted">{label}</dt><dd className="break-words whitespace-pre-wrap">{value}</dd></div>)}
      </dl>
      <LinkList links={o.documents} />
    </details>
  );
}

export function OpportunitiesPage() {
  const day = useDay();
  const all = useRows("opportunities");
  const [filters, setFilters] = useState<Filters>(START);
  if (!day) return <PageLoading />;
  return <Content day={day} all={all} filters={filters} setFilters={setFilters} />;
}

function Content({ day, all, filters, setFilters }: { day: Day; all: Opportunity[]; filters: Filters; setFilters: (f: Filters) => void }) {
  const { today, settings } = day;
  const form = useRecordForm(spec(today));
  const [month, setMonth] = useState<MonthStr | null>(null);
  const filtered = filterOpportunities(all, filters, today, settings.weekStart);
  const shown = month ? filtered.filter((o) => o.deadline && monthOf(o.deadline) === month) : filtered;
  const pick = (key: keyof Filters, label: string, entries: Record<string, string>, any?: string) => (
    <select className="field" aria-label={label} value={filters[key]} onChange={(e) => setFilters({ ...filters, [key]: e.target.value } as Filters)}>
      {any && <option value="">{any}</option>}
      {options(entries).map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
    </select>
  );
  const change = (o: Opportunity, patch: Partial<Opportunity>) => void updateRecord("opportunities", o.id, patch).catch(reportError);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1>Opportunities</h1>
        <button className="btn btn-primary" onClick={() => form.add({ type: "other", deadlineKind: "date", status: "notApplied" })}><Plus size={18} aria-hidden /> Add opportunity</button>
      </div>
      <div className="grid grid-cols-2 gap-2 lg:grid-cols-3">
        <input type="search" className="field col-span-2 lg:col-span-1" aria-label="Search opportunities" placeholder="Search" value={filters.search} onChange={(e) => setFilters({ ...filters, search: e.target.value })} />
        {pick("view", "View", VIEWS)}
        {pick("sort", "Sort by", SORTS)}
        {pick("type", "Type", OPPORTUNITY_TYPES, "Any type")}
        {pick("status", "Status", OPPORTUNITY_STATUS, "Any status")}
        {pick("priority", "Priority", { high: "High priority", medium: "Medium priority", low: "Low priority" }, "Any priority")}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p role="status" className="text-sm text-muted">Showing {shown.length} of {all.length}{month && ", with a deadline this month"}</p>
        <button className="btn" onClick={() => setMonth(month ? null : monthOf(today))}>{month ? "Hide calendar" : "Show deadline calendar"}</button>
      </div>
      {month && <DeadlineCalendar month={month} setMonth={setMonth} list={filtered} today={today} weekStart={settings.weekStart} />}
      {shown.length > 0 && (
        <ul className="rounded-2xl border border-line bg-surface px-4 py-1 sm:px-6">
          {shown.map((o) => (
            <RecordRow key={o.id} title={o.name} onEdit={() => form.edit(o)}
              detail={
                <>
                  <p>{joined([o.organization, OPPORTUNITY_TYPES[o.type], o.format && FORMAT[o.format], o.priority && `${o.priority} priority`])}</p>
                  <p className="text-base text-ink">{deadlineText(o, today)}{o.deadline && <span className="text-sm text-muted"> ({formatDate(o.deadline)}{o.deadlineTimeZone && `, ${o.deadlineTimeZone}`})</span>}</p>
                  {o.nextSteps && <p>Next: {o.nextSteps}</p>}
                  {o.followUpDate && <p>Follow up {relativeDay(today, o.followUpDate)}</p>}
                </>
              }
            >
              <div className="mt-2 flex flex-wrap items-center gap-x-5 gap-y-2">
                <label className="flex min-h-11 cursor-pointer items-center gap-2">
                  <input type="checkbox" className="size-5 accent-accent" aria-label={`Applied to ${o.name}`} checked={o.appliedDate !== null} onChange={(e) => change(o, setApplied(o, e.target.checked, today))} />
                  {o.appliedDate ? `Applied ${formatDate(o.appliedDate)}` : "Applied"}
                </label>
                <select className="field w-auto!" aria-label={`Status of ${o.name}`} value={o.status} onChange={(e) => {
                  const status = e.target.value as Opportunity["status"];
                  change(o, { status, appliedDate: o.appliedDate ?? (status === "applied" ? today : null) });
                }}>
                  {options(OPPORTUNITY_STATUS).map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
                </select>
                {o.url && <ExternalLink href={o.url}>Official page</ExternalLink>}
                <button className="min-h-11 text-sm underline underline-offset-4" onClick={() => change(o, { archived: !o.archived })}>{o.archived ? "Restore" : "Archive"}</button>
              </div>
              <Details o={o} today={today} />
            </RecordRow>
          ))}
        </ul>
      )}
      {!shown.length && !month && (
        <Card title={all.length ? "Nothing matches" : "No opportunities yet"}>
          {all.length ? <button className="btn" onClick={() => setFilters(START)}>Clear filters</button> : <p className="text-muted">Add one when you find it. Only the name is required, and you can fill in the rest later.</p>}
        </Card>
      )}
      {form.form}
    </div>
  );
}

/** For the Overview. */
export function UpcomingOpportunities({ day }: { day: Day }) {
  const next = upcomingDeadlines(useRows("opportunities"), day.today).slice(0, 5);
  return (
    <div>
      <ul className="space-y-2">{next.map((o) => <li key={o.id} className="flex justify-between gap-4"><span className="min-w-0 break-words">{o.name}</span><span className="shrink-0 text-muted">{deadlineText(o, day.today)}</span></li>)}</ul>
      {!next.length && <p className="text-muted">No upcoming deadlines.</p>}
      <p className="mt-3"><Link href="/opportunities/" className="link">Open Opportunities</Link></p>
    </div>
  );
}
