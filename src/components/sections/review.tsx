"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Bars } from "@/components/trend-chart";
import { Card, Progress } from "@/components/ui";
import type { BackupData } from "@/lib/backup";
import { addDays, addMonths, clampDate, dateRange, daysBetween, formatDate, monthDates, monthOf, startOfWeek, yearMonths, type DateStr } from "@/lib/dates";
import { courseGrade, estimateGpa } from "@/lib/grades";
import type { Day } from "@/lib/hooks";
import { OPPORTUNITY_STATUS } from "@/lib/opportunities";
import { finished, measurePoints, measures, outcomes, reflections, shortDate, withUnit, type Result } from "@/lib/reports";
import { prayerCounts, weekDates, type Logs } from "@/lib/stats";
import { Counts } from "./worship";

export type Period = "week" | "month" | "year";
type Props = { day: Day; data: BackupData; logs: Logs };

const number = (n: number) => n.toLocaleString("en-GB", { maximumFractionDigits: 1 });
const valueText = (result: Result, unit: string) => (result.value === null ? "No entries yet" : withUnit(result.value, unit));

/** Weeks and months never reach outside the tracker year. */
function periodDates(period: Period, date: DateStr, year: number, weekStart: number): DateStr[] {
  if (period === "year") return dateRange(`${year}-01-01`, `${year}-12-31`);
  if (period === "month") return monthDates(monthOf(date));
  return weekDates(date, weekStart).filter((d) => d.startsWith(`${year}-`));
}

export function Review({ period, day, data, logs }: Props & { period: Period }) {
  const { settings, today } = day;
  const { year, weekStart } = settings;
  const [chosen, setDate] = useState<DateStr>(day.max);
  const [first, last] = [`${year}-01-01`, `${year}-12-31`];
  const date = clampDate(chosen, first, last);
  const dates = periodDates(period, date, year, weekStart);
  const [start, end] = [dates[0]!, dates.at(-1)!];
  const move = (by: number) => setDate(clampDate(period === "week" ? addDays(date, by * 7) : addMonths(`${monthOf(date)}-01`, by), first, last));
  const heading = period === "year" ? String(year) : period === "month" ? formatDate(start, { month: "long", year: "numeric" }) : `${shortDate(start)} to ${formatDate(end, { day: "numeric", month: "short", year: "numeric" })}`;
  const elapsed = clampDate(today, first, end) >= start && today >= start ? daysBetween(start, today < end ? today : end) + 1 : 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-2">
        {period !== "year" && (
          <>
            <button className="btn px-2.5" aria-label={`Previous ${period}`} disabled={start <= first} onClick={() => move(-1)}><ChevronLeft size={20} aria-hidden /></button>
            <button className="btn px-2.5" aria-label={`Next ${period}`} disabled={end >= last} onClick={() => move(1)}><ChevronRight size={20} aria-hidden /></button>
          </>
        )}
        <h2 aria-live="polite" className="text-xl">{heading}</h2>
        <p className="text-sm text-muted">{elapsed === 0 ? "Hasn't started yet" : elapsed < dates.length ? `${elapsed} of ${dates.length} days so far` : `${dates.length} days`}</p>
      </div>
      {elapsed > 0 && <Numbers period={period} day={day} data={data} logs={logs} dates={dates} />}
      <Finished data={data} logs={logs} dates={dates} period={period} />
      {period !== "week" && <Standing day={day} data={data} dates={dates} />}
      {elapsed === 0 && <p className="max-w-prose text-muted">Totals appear here once the period begins. Days without an entry are never counted against you.</p>}
    </div>
  );
}

function Numbers({ period, day, data, logs, dates }: Props & { period: Period; dates: DateStr[] }) {
  const { settings, today } = day;
  const all = measures(data, logs, settings, today);
  const [metric, setMetric] = useState("fajr");
  const shown = all.find((m) => m.id === metric) ?? all[0]!;
  const groups = [...new Set(all.map((m) => m.group))];
  const books = all.find((m) => m.id === "books")!.of(dates).value ?? 0;

  const periods = period === "year"
    ? yearMonths(settings.year).map((m) => ({ key: m, label: formatDate(`${m}-01`, { month: "short" }).slice(0, 3), title: formatDate(`${m}-01`, { month: "long" }), dates: monthDates(m) }))
    : [...new Set(dates.map((d) => startOfWeek(d, settings.weekStart)))].map((w) => {
        const inside = dateRange(w, addDays(w, 6)).filter((d) => dates.includes(d));
        return { key: w, label: shortDate(inside[0]!), title: `${shortDate(inside[0]!)} to ${shortDate(inside.at(-1)!)}`, dates: inside };
      });

  return (
    <>
      <div className="grid items-start gap-6 lg:grid-cols-2">
        <Card title="Fajr"><Counts counts={prayerCounts(logs, dates, today, ["fajr"])} /></Card>
        <Card title="All five prayers"><Counts counts={prayerCounts(logs, dates, today)} /></Card>
        {period === "month" && <div className="lg:col-span-2"><Card title="Books this month"><Progress label="Completed" value={books} max={settings.booksMonthlyTarget} /></Card></div>}
      </div>
      {period !== "week" && (
        <Card title={period === "year" ? "Month by month" : "Week by week"}>
          <select className="field mb-3 w-auto! max-w-full" aria-label="Show in the chart" value={shown.id} onChange={(e) => setMetric(e.target.value)}>
            {groups.map((g) => <optgroup key={g} label={g}>{all.filter((m) => m.group === g).map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}</optgroup>)}
          </select>
          <Bars key={shown.id} points={measurePoints(shown, periods)} unit={shown.unit} />
        </Card>
      )}
      <div className="grid items-start gap-6 lg:grid-cols-2">
        {groups.map((g) => (
          <Card key={g} title={g}>
            <dl>
              {all.filter((m) => m.group === g && m.id !== "fajr" && m.id !== "prayers").map((m) => {
                const result = m.of(dates);
                return (
                  <div key={m.id} className="flex items-baseline justify-between gap-4 border-b border-line py-2.5 last:border-b-0">
                    <dt>{m.label}</dt>
                    <dd className="text-right">
                      <span className="font-semibold tabular-nums">{valueText(result, m.unit)}</span>
                      {result.value !== null && result.note && <span className="block text-sm text-muted">{result.note}</span>}
                    </dd>
                  </div>
                );
              })}
            </dl>
          </Card>
        ))}
      </div>
    </>
  );
}

function Finished({ data, logs, dates, period }: { data: BackupData; logs: Logs; dates: DateStr[]; period: Period }) {
  const groups = finished(data, dates);
  const notes = period === "year" ? [] : reflections(logs, dates);
  if (!groups.length && !notes.length) return null;
  return (
    <div className="grid items-start gap-6 lg:grid-cols-2">
      {groups.length > 0 && (
        <Card title="Finished">
          <div className="space-y-4">{groups.map((g) => <div key={g.label}><h3 className="text-sm text-muted">{g.label}</h3><ul className="mt-1 space-y-1">{g.items.map((item, i) => <li key={i} className="break-words">{item}</li>)}</ul></div>)}</div>
        </Card>
      )}
      {notes.length > 0 && (
        <Card title="Reflections">
          <dl className="space-y-3">{notes.map((n) => <div key={n.date}><dt className="text-sm text-muted">{formatDate(n.date, { weekday: "short", day: "numeric", month: "short" })}</dt><dd className="break-words whitespace-pre-wrap">{n.text}</dd></div>)}</dl>
        </Card>
      )}
    </div>
  );
}

/** Things that only have a current state, so they're labelled as today's and not the period's. */
function Standing({ day, data, dates }: { day: Day; data: BackupData; dates: DateStr[] }) {
  const { settings } = day;
  const courses = data.courses.filter((c) => !c.archived);
  const estimate = estimateGpa(data.courses, settings);
  const { applied, byStatus } = outcomes(data, dates);
  const line = (label: string, value: string) => <div key={label} className="flex justify-between gap-4 border-b border-line py-2.5 last:border-b-0"><dt className="min-w-0 break-words">{label}</dt><dd className="shrink-0 font-medium tabular-nums">{value}</dd></div>;
  return (
    <div className="grid items-start gap-6 lg:grid-cols-2">
      <Card title="Academics today">
        <dl>
          {line("Official GPA", settings.academic.officialGpa?.toFixed(2) ?? "Not entered")}
          {line("Estimated GPA", estimate.gpa === null ? "Not enough details" : `${estimate.gpa.toFixed(2)} of ${settings.gpaTarget.toFixed(2)}`)}
          {courses.map((c) => {
            const grade = courseGrade(c, data.assessments).percent;
            return <div key={c.id}>{line(c.name, c.finalGrade ? `Final ${c.finalGrade}` : grade !== null ? `${number(grade)}% so far` : c.currentGrade ? `Current ${c.currentGrade}` : "No scores")}</div>;
          })}
        </dl>
        <p className="mt-3 text-sm text-muted">Percentages and the estimated GPA come from what you entered, not from AUC. <Link href="/academics/" className="text-ink underline underline-offset-4">Open Academics</Link></p>
      </Card>
      <Card title="Opportunity outcomes">
        {applied ? (
          <>
            <p className="mb-2">Where the {applied === 1 ? "one" : applied} you applied for in this period {applied === 1 ? "stands" : "stand"} today:</p>
            <dl>{byStatus.map(([status, count]) => line(OPPORTUNITY_STATUS[status], String(count)))}</dl>
          </>
        ) : <p className="text-muted">No applications dated in this period.</p>}
      </Card>
    </div>
  );
}
