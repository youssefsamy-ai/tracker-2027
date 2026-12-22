"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import Link from "next/link";
import { useId, useState } from "react";
import { AREAS } from "@/lib/areas";
import { updateDay, type Change, type DailyLog } from "@/lib/daily";
import { addDays, formatDate, type MonthStr } from "@/lib/dates";
import { areaProgress } from "@/lib/goals";
import { useRows, type Day } from "@/lib/hooks";
import { reportError } from "@/lib/notify";
import type { AreaId } from "@/lib/schema";
import { percent, type Summary } from "@/lib/stats";

export const saveDay = (date: string, change: Change | ((log: DailyLog) => Change)) =>
  void updateDay(date, typeof change === "function" ? change : () => change).catch(reportError);

export function Card({ title, id, action, children }: { title: string; id?: string; action?: React.ReactNode; children: React.ReactNode }) {
  const auto = useId();
  const headingId = id ?? auto;
  return (
    <section aria-labelledby={headingId} className="card p-4 sm:p-6">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <h2 id={headingId}>{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}

type Option<V> = { value: V; label: string };

/** One tap to choose, tap again to clear. Nothing chosen means "not recorded". */
export function Choice<V extends string | boolean>({ label, options, value, onChange }: {
  label: string; options: readonly Option<V>[]; value: V | null; onChange: (value: V | null) => void;
}) {
  return (
    <div role="group" aria-label={label} className="flex overflow-hidden rounded-full border border-field/70">
      {options.map((option) => (
        <button
          key={String(option.value)}
          type="button"
          aria-pressed={value === option.value}
          onClick={() => onChange(value === option.value ? null : option.value)}
          className="min-h-11 flex-1 border-l border-line px-3.5 text-sm whitespace-nowrap transition-colors first:border-l-0 hover:bg-accent-soft focus-visible:-outline-offset-3 aria-pressed:bg-accent aria-pressed:font-semibold aria-pressed:text-accent-ink"
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

export function Row({ label, hint, children }: { label: string; hint?: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="flex min-h-14 items-center justify-between gap-3 border-b border-line py-1.5 last:border-b-0">
      <div className="min-w-0">
        <p>{label}</p>
        {hint && <p className="text-sm text-muted">{hint}</p>}
      </div>
      <div className="shrink-0">{children}</div>
    </div>
  );
}

const DONE = [{ value: true, label: "Done" }, { value: false, label: "Not done" }] as const;

export function HabitRow({ label, hint, value, onChange }: { label: string; hint?: React.ReactNode; value: boolean | null; onChange: (value: boolean | null) => void }) {
  return <Row label={label} hint={hint}><Choice label={label} options={DONE} value={value} onChange={onChange} /></Row>;
}

/** Saves as you type. Invalid numbers show a message and are never stored. */
export function NumberInput({ label, value, unit, max = 100_000, integer, onSave }: {
  label: string; value: number | null; unit?: string; max?: number; integer?: boolean; onSave: (value: number | null) => void;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const [error, setError] = useState("");
  const errorId = useId();
  return (
    <div>
      <div className="flex items-center gap-2">
        <input
          className="field w-24! text-right tabular-nums"
          type="number" min={0} max={max} step="any" inputMode={integer ? "numeric" : "decimal"}
          aria-label={unit ? `${label}, ${unit}` : label}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? errorId : undefined}
          value={draft ?? value ?? ""}
          onChange={(e) => {
            const number = e.target.value === "" ? null : e.target.valueAsNumber;
            const problem = e.target.validity.badInput ? "Enter a number"
              : number === null ? ""
              : number < 0 || number > max ? `Enter 0 to ${max.toLocaleString("en-GB")}`
              : integer && !Number.isInteger(number) ? "Enter a whole number" : "";
            setDraft(e.target.value);
            setError(problem);
            if (!problem) onSave(number);
          }}
          onBlur={() => !error && setDraft(null)}
        />
        {unit && <span className="text-sm text-muted">{unit}</span>}
      </div>
      {error && <p id={errorId} role="alert" className="mt-1 text-sm text-danger">{error}</p>}
    </div>
  );
}

/** Saves as you type. */
export function TextInput({ label, value, rows = 1, placeholder, max = 20_000, onSave }: { label: string; value: string; rows?: number; placeholder?: string; max?: number; onSave: (value: string) => void }) {
  const [draft, setDraft] = useState<string | null>(null);
  const id = useId();
  const props = {
    id, placeholder, className: "field", maxLength: max, value: draft ?? value,
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
      setDraft(e.target.value);
      onSave(e.target.value);
    },
    onBlur: () => setDraft(null),
  };
  return (
    <div className="space-y-1 pt-3">
      <label htmlFor={id} className="block text-sm text-muted">{label}</label>
      {rows > 1 ? <textarea rows={rows} {...props} /> : <input {...props} />}
    </div>
  );
}

export function DayNav({ day }: { day: Day }) {
  const { date, setDate, min, max } = day;
  return (
    <div className="flex items-center gap-2">
      <button className="btn px-2.5" aria-label="Previous day" disabled={date <= min} onClick={() => setDate(addDays(date, -1))}><ChevronLeft size={20} aria-hidden /></button>
      <input type="date" className="field w-40!" aria-label="Day" value={date} min={min} max={max} onChange={(e) => e.target.value && setDate(e.target.value)} />
      <button className="btn px-2.5" aria-label="Next day" disabled={date >= max} onClick={() => setDate(addDays(date, 1))}><ChevronRight size={20} aria-hidden /></button>
      {date !== max && <button className="btn px-3" onClick={() => setDate(max)}>{day.today === max ? "Today" : "Latest"}</button>}
    </div>
  );
}

export function MonthNav({ month, setMonth, year }: { month: MonthStr; setMonth: (month: MonthStr) => void; year: number }) {
  const shift = (by: number) => {
    const next = Number(month.slice(5)) + by;
    if (next >= 1 && next <= 12) setMonth(`${year}-${String(next).padStart(2, "0")}`);
  };
  return (
    <div className="flex items-center gap-1">
      <button className="btn border-transparent px-2.5" aria-label="Previous month" disabled={month.endsWith("-01")} onClick={() => shift(-1)}><ChevronLeft size={20} aria-hidden /></button>
      <p aria-live="polite" className="min-w-32 text-center font-medium">{formatDate(`${month}-01`, { month: "long", year: "numeric" })}</p>
      <button className="btn border-transparent px-2.5" aria-label="Next month" disabled={month.endsWith("-12")} onClick={() => shift(1)}><ChevronRight size={20} aria-hidden /></button>
    </div>
  );
}

/** Shown in place of daily entry before the tracker year starts. */
export function NotStarted({ year }: { year: number }) {
  return (
    <p className="max-w-prose text-muted">
      Daily entries open on 1 January {year}. To try them before then, change the tracker year in{" "}
      <Link href="/settings/#year" className="text-ink underline underline-offset-4">Settings</Link>.
    </p>
  );
}

export function Progress({ label, value, max, text }: { label: string; value: number; max: number; text?: string }) {
  const portion = max > 0 ? Math.min(1, value / max) : 0;
  return (
    <div>
      <div className="mb-1.5 flex justify-between gap-4">
        <span>{label}</span>
        <span className="font-medium tabular-nums">{text ?? `${value} of ${max}`}</span>
      </div>
      <div role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={max} aria-valuenow={Math.min(value, max)} aria-valuetext={text ?? `${value} of ${max}`} className="h-1.5 overflow-hidden rounded-full bg-line">
        <div className="h-full rounded-full bg-accent" style={{ width: `${portion * 100}%` }} />
      </div>
    </div>
  );
}

/** A circle that fills. The number is always written inside or beside it. */
export function Ring({ value, label, size = 64, children }: { value: number; label: string; size?: number; children?: React.ReactNode }) {
  const r = 26;
  const length = 2 * Math.PI * r;
  return (
    <span role="img" aria-label={label} className="relative inline-grid shrink-0 place-items-center" style={{ width: size, height: size }}>
      <svg viewBox="0 0 60 60" className="absolute inset-0 -rotate-90" aria-hidden>
        <circle cx="30" cy="30" r={r} fill="none" stroke="var(--line)" strokeWidth="4" />
        {value > 0 && <circle cx="30" cy="30" r={r} fill="none" stroke={value >= 1 ? "var(--gold)" : "var(--accent)"} strokeWidth="4" strokeLinecap="round" strokeDasharray={`${Math.min(1, value) * length} ${length}`} />}
      </svg>
      <span aria-hidden className="relative text-sm font-semibold tabular-nums">{children ?? `${Math.round(value * 100)}%`}</span>
    </span>
  );
}

export const AreaDot = ({ area }: { area: AreaId }) => <span aria-hidden className="inline-block size-2.5 shrink-0 rounded-full" style={{ background: AREAS[area].color }} />;

/** On a phone, the way back from one of the four career pages. The sidebar shows it on larger screens. */
export const CareerLink = () => <p className="-mb-4 lg:hidden"><Link href="/career/" className="link text-sm text-muted">Career &amp; Research</Link></p>;

/** Top of each life area: its name, and how far its goals have come. */
export function AreaHead({ area, title, children }: { area: AreaId; title?: string; children?: React.ReactNode }) {
  const goals = useRows("goals");
  const progress = areaProgress(goals, area);
  const count = goals.filter((g) => g.area === area && !g.archived).length;
  return (
    <header className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
      <div>
        <h1>{title ?? AREAS[area].label}</h1>
        {children && <p className="mt-2 max-w-prose text-muted">{children}</p>}
      </div>
      {progress !== null && (
        <Link href={`/goals/#${area}`} className="flex items-center gap-3 rounded-full pr-4 hover:bg-accent-soft">
          <Ring value={progress} label={`${Math.round(progress * 100)}% of the way`} size={56} />
          <span className="underline underline-offset-4">{count === 1 ? "My goal here" : `My ${count} goals here`}</span>
        </Link>
      )}
    </header>
  );
}

/** A rate always appears with what it was measured from. */
export function SummaryLine({ label, summary }: { label: string; summary: Summary }) {
  return (
    <div className="flex items-baseline justify-between gap-4 border-b border-line py-2.5 last:border-b-0">
      <p>{label}</p>
      <p className="shrink-0 text-right">
        <span className="font-semibold tabular-nums">{percent(summary.rate)}</span>
        {summary.recorded > 0 && <span className="block text-sm text-muted">{summary.done} of {summary.recorded} recorded</span>}
      </p>
    </div>
  );
}

export const PageLoading = () => <p className="text-muted">Loading…</p>;
