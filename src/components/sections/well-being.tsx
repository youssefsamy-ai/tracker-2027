"use client";

import { Plus } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { RecordRow, useRecordForm, type FormSpec } from "@/components/record-form";
import { TrendChart } from "@/components/trend-chart";
import { AreaHead, Card, DayNav, NotStarted, NumberInput, PageLoading, Progress, Row, saveDay, SummaryLine, TextInput } from "@/components/ui";
import { deleteReading, saveReading } from "@/lib/daily";
import { formatDate, monthDates, monthOf, yearMonths } from "@/lib/dates";
import { createRecord, updateRecord } from "@/lib/db";
import { useDay, useLogs, useRows, type Day } from "@/lib/hooks";
import { reportError } from "@/lib/notify";
import type { Rec } from "@/lib/schema";
import { booksCompletedIn, habitSummary, totalsByDate, weekDates, withinScreenTarget, type Logs } from "@/lib/stats";

type Book = Rec<"books">;
const STATUS: Record<Book["status"], string> = { reading: "Reading", wantToRead: "Want to read", completed: "Completed", paused: "Paused", dropped: "Dropped" };
const statusOptions = Object.entries(STATUS).map(([value, label]) => ({ value, label }));

const bookSpec: FormSpec<"books"> = {
  table: "books",
  noun: "book",
  check: (d) => ({
    currentPage: typeof d.currentPage === "number" && typeof d.totalPages === "number" && d.currentPage > d.totalPages ? "This is past the last page" : undefined,
    completedDate:
      d.status === "completed" && !d.completedDate ? "Add the completion date, so it counts in the right month"
      : d.startDate && d.completedDate && String(d.completedDate) < String(d.startDate) ? "This is before the start date" : undefined,
  }),
  // An emptied page field means the start of the book.
  save: (id, values) => {
    const book = { ...values, currentPage: values.currentPage ?? 0, completedDate: values.status === "completed" ? values.completedDate : null } as Partial<Book>;
    return id ? updateRecord("books", id, book) : createRecord("books", book);
  },
  fields: [
    { key: "title", label: "Title", type: "text", required: true },
    { key: "author", label: "Author", type: "text" },
    { key: "genre", label: "Genre", type: "text" },
    { key: "status", label: "Status", type: "select", options: statusOptions },
    { key: "totalPages", label: "Total pages", type: "number" },
    { key: "currentPage", label: "Current page", type: "number", hint: "Reading entries move this forward for you." },
    { key: "startDate", label: "Started", type: "date" },
    { key: "completedDate", label: "Completed", type: "date" },
    { key: "rating", label: "Rating", type: "number", hint: "1 to 5, optional." },
    { key: "notes", label: "Notes", type: "textarea" },
    { key: "archived", label: "Archived", type: "checkbox" },
  ],
};

function readingSpec(day: Day, books: Book[]): FormSpec<"readingLogs"> {
  return {
    table: "readingLogs",
    noun: "reading entry",
    check: (d) => ({
      date: d.date && (String(d.date) < day.min || String(d.date) > day.max) ? `Choose a date from ${formatDate(day.min)} to ${formatDate(day.max)}` : undefined,
      pages: !d.pages && !d.minutes ? "Enter pages or minutes" : undefined,
    }),
    save: (id, v) => saveReading(id, { bookId: (v.bookId as string) || null, date: String(v.date), pages: (v.pages as number) ?? null, minutes: (v.minutes as number) ?? null, notes: String(v.notes ?? "") }),
    remove: deleteReading,
    fields: [
      { key: "bookId", label: "Book", type: "select", emptyLabel: "No specific book", options: books.map((b) => ({ value: b.id, label: b.title })) },
      { key: "pages", label: "Pages read", type: "number" },
      { key: "minutes", label: "Minutes read", type: "number" },
      { key: "date", label: "Date", type: "date", required: true },
      { key: "notes", label: "Notes", type: "textarea" },
    ],
  };
}

const readingDetail = (r: Rec<"readingLogs">) => [r.pages !== null && `${r.pages} pages`, r.minutes !== null && `${r.minutes} min`].filter(Boolean).join(", ");

/** Reading on the selected day, for the check-in. */
export function DayReading({ day }: { day: Day }) {
  const books = useRows("books");
  const entries = useRows("readingLogs").filter((r) => r.date === day.date);
  const form = useRecordForm(readingSpec(day, books.filter((b) => !b.archived || entries.some((e) => e.bookId === b.id))));
  const current = books.filter((b) => b.status === "reading" && !b.archived);
  return (
    <div>
      <ul>{entries.map((r) => <RecordRow key={r.id} title={books.find((b) => b.id === r.bookId)?.title ?? "Reading"} detail={readingDetail(r)} onEdit={() => form.edit(r)} />)}</ul>
      <div className="py-2">
        <button className="btn" onClick={() => form.add({ date: day.date, bookId: current.length === 1 ? current[0]!.id : null })}><Plus size={18} aria-hidden /> Reading</button>
      </div>
      {form.form}
    </div>
  );
}

export function ScreenRow({ day, logs }: { day: Day; logs: Logs }) {
  const log = logs.get(day.date);
  const target = day.settings.screenTimeTarget;
  const within = log ? withinScreenTarget(log, target) : null;
  const hint = target === null ? "No target set" : within === null ? `Target: ${target} minutes` : within ? `Within your ${target}-minute target` : `Over your ${target}-minute target`;
  return (
    <Row label="Phone screen time" hint={hint}>
      <NumberInput key={day.date} label="Phone screen time" unit="min" max={1440} value={log?.screenMinutes ?? null} onSave={(screenMinutes) => saveDay(day.date, { screenMinutes })} />
    </Row>
  );
}

export function CurrentBooks({ day }: { day: Day }) {
  const books = useRows("books");
  const reading = books.filter((b) => b.status === "reading" && !b.archived);
  const done = booksCompletedIn(books, monthOf(day.date));
  return (
    <div className="space-y-5">
      <Progress label={`Books completed in ${formatDate(day.date, { month: "long" })}`} value={done} max={day.settings.booksMonthlyTarget} />
      {reading.map((b) => <BookProgress key={b.id} book={b} />)}
      {!reading.length && <p className="text-muted">No book marked as reading. <Link href="/well-being/" className="text-ink link">Open your library</Link></p>}
    </div>
  );
}

const BookProgress = ({ book }: { book: Book }) =>
  book.totalPages ? <Progress label={book.title} value={book.currentPage} max={book.totalPages} text={`Page ${book.currentPage} of ${book.totalPages}`} />
  : <p className="flex justify-between gap-4"><span>{book.title}</span><span>Page {book.currentPage}</span></p>;

function Library({ day }: { day: Day }) {
  const [filter, setFilter] = useState<Book["status"] | "all" | "archived">("all");
  const form = useRecordForm(bookSpec);
  const books = useRows("books");
  const shown = books
    .filter((b) => (filter === "archived" ? b.archived : !b.archived && (filter === "all" || b.status === filter)))
    .sort((a, b) => statusOptions.findIndex((s) => s.value === a.status) - statusOptions.findIndex((s) => s.value === b.status) || a.title.localeCompare(b.title));
  return (
    <Card title="Library" action={<button className="btn" onClick={() => form.add({ status: "wantToRead", currentPage: 0 })}><Plus size={18} aria-hidden /> Add book</button>}>
      <select className="field mb-2 w-auto!" aria-label="Show books" value={filter} onChange={(e) => setFilter(e.target.value as typeof filter)}>
        <option value="all">All books</option>
        {statusOptions.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
        <option value="archived">Archived</option>
      </select>
      <ul>
        {shown.map((b) => (
          <RecordRow
            key={b.id}
            title={b.title}
            detail={[b.author, STATUS[b.status], b.completedDate && formatDate(b.completedDate), b.rating && `rated ${b.rating} of 5`].filter(Boolean).join(", ")}
            onEdit={() => form.edit(b)}
          >
            {(b.status === "reading" || b.status === "paused") && <div className="mt-2"><BookProgress book={b} /></div>}
            {b.status === "reading" && b.totalPages !== null && b.currentPage >= b.totalPages && (
              <div className="mt-3 flex flex-wrap items-center gap-3 rounded-lg bg-accent-soft p-3">
                <p>You&apos;ve reached the last page.</p>
                <button className="btn btn-primary" onClick={() => void updateRecord("books", b.id, { status: "completed", completedDate: day.today }).catch(reportError)}>Mark as completed today</button>
              </div>
            )}
          </RecordRow>
        ))}
      </ul>
      {!shown.length && <p className="py-2 text-muted">{books.length ? "No books match this filter." : "Add a book to start your library."}</p>}
      {form.form}
    </Card>
  );
}

export function WellBeingPage() {
  const day = useDay();
  if (!day) return <PageLoading />;
  return <WellBeingContent day={day} />;
}

function WellBeingContent({ day }: { day: Day }) {
  const logs = useLogs();
  const books = useRows("books");
  const entries = useRows("readingLogs");
  const [all, setAll] = useState(false);
  const history = useRecordForm(readingSpec(day, books));
  const { settings, date, today } = day;
  const log = logs.get(date);
  const chart = { year: settings.year, anchor: day.max, weekStart: settings.weekStart };
  const target = settings.screenTimeTarget;
  const pages = totalsByDate(entries, (r) => r.pages);
  const total = (dates: string[]) => dates.reduce((sum, d) => sum + (pages.get(d) ?? 0), 0);
  const sorted = entries.filter((r) => r.date.startsWith(`${settings.year}-`)).sort((a, b) => (a.date > b.date ? -1 : 1));
  const byMonth = yearMonths(settings.year).map((m) => ({ m, n: booksCompletedIn(books, m) }));

  return (
    <div className="space-y-6">
      <AreaHead area="mental">Less screen time, more pages.</AreaHead>
      {!day.open ? <NotStarted year={settings.year} /> : (
        <Card title={formatDate(date, { weekday: "long", day: "numeric", month: "long" })} action={<DayNav day={day} />}>
          <div className="grid gap-x-10 gap-y-4 lg:grid-cols-2">
            <div>
              <ScreenRow day={day} logs={logs} />
              <Row label="Social media" hint="Optional">
                <NumberInput key={date} label="Social media time" unit="min" max={1440} value={log?.socialMinutes ?? null} onSave={(socialMinutes) => saveDay(date, { socialMinutes })} />
              </Row>
              <TextInput key={date} label="What shaped your phone use today?" rows={2} value={log?.screenNote ?? ""} onSave={(screenNote) => saveDay(date, { screenNote })} />
            </div>
            <div><h3 className="font-medium">Reading</h3><DayReading day={day} /></div>
          </div>
        </Card>
      )}
      <Card title="Screen time">
        <TrendChart name="Screen time" unit="minutes" combine="average" target={target} {...chart}
          values={new Map([...logs].flatMap(([d, l]) => (l.screenMinutes === null ? [] : [[d, l.screenMinutes] as const])))} />
        {target !== null && (
          <div className="mt-2">
            <SummaryLine label="Days within target, this week" summary={habitSummary(logs, weekDates(date, settings.weekStart), today, (l) => withinScreenTarget(l, target))} />
            <SummaryLine label="Days within target, this month" summary={habitSummary(logs, monthDates(monthOf(date)), today, (l) => withinScreenTarget(l, target))} />
          </div>
        )}
        <p className="mt-3 text-sm text-muted">You enter this yourself. A website can&apos;t read your phone&apos;s screen-time report.</p>
      </Card>
      <Library day={day} />
      <Card title="Pages read">
        <p className="mb-4">{total([date])} on this day, {total(weekDates(date, settings.weekStart))} this week, {total(monthDates(monthOf(date)))} this month</p>
        <TrendChart name="Pages read" unit="pages" combine="sum" {...chart} values={pages} />
      </Card>
      <Card title={`Books completed in ${settings.year}`}>
        <ul className="grid grid-cols-3 gap-x-6 gap-y-3 sm:grid-cols-6">
          {byMonth.map(({ m, n }) => <li key={m}><span className="block text-sm text-muted">{formatDate(`${m}-01`, { month: "long" })}</span><span className="text-xl font-semibold tabular-nums">{n}</span></li>)}
        </ul>
        <p className="mt-4 text-sm text-muted">Your target is {settings.booksMonthlyTarget} a month.</p>
      </Card>
      <Card title="Reading history">
        <ul>
          {(all ? sorted : sorted.slice(0, 8)).map((r) => (
            <RecordRow key={r.id} title={books.find((b) => b.id === r.bookId)?.title ?? "Reading"} detail={[formatDate(r.date), readingDetail(r), r.notes].filter(Boolean).join(", ")} onEdit={() => history.edit(r)} />
          ))}
        </ul>
        {!sorted.length && <p className="text-muted">No reading entries yet.</p>}
        {sorted.length > 8 && <button className="btn mt-3" onClick={() => setAll(!all)}>{all ? "Show fewer" : `Show all ${sorted.length}`}</button>}
        {history.form}
      </Card>
    </div>
  );
}
