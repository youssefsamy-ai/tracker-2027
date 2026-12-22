"use client";

import { useLiveQuery } from "dexie-react-hooks";
import Link from "next/link";
import { daysInMonth, formatDate, localDate, yearStatus, type DateStr } from "@/lib/dates";
import { getMeta } from "@/lib/db";
import { LAST_BACKUP_KEY } from "@/lib/download";
import { useSettings, useToday } from "@/lib/hooks";
import type { Settings } from "@/lib/schema";

function greeting(hour: number) {
  if (hour >= 4 && hour < 12) return "Good morning";
  if (hour >= 12 && hour < 18) return "Good afternoon";
  return "Good evening";
}

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

function yearSentence(today: DateStr, year: number) {
  const status = yearStatus(today, year);
  if (status.phase === "before") return `${year} starts in ${plural(status.daysUntil, "day")}`;
  if (status.phase === "after") return `${year} is complete`;
  return `Day ${status.dayNumber} of ${status.total}`;
}

/** Every day of the year, one row per month. */
function YearMap({ today, settings }: { today: DateStr; settings: Settings }) {
  const { year, ramadanStart, ramadanEnd } = settings;
  return (
    <section aria-labelledby="year-heading" className="rounded-2xl border border-line bg-surface p-4 sm:p-6">
      <h2 id="year-heading" className="text-2xl font-bold tracking-tight">{yearSentence(today, year)}</h2>
      <div aria-hidden className="mt-5 space-y-[3px] sm:space-y-1">
        {Array.from({ length: 12 }, (_, m) => {
          const month = String(m + 1).padStart(2, "0");
          return (
            <div key={month} className="grid grid-cols-[2rem_repeat(31,minmax(0,1fr))] items-center gap-[2px] sm:grid-cols-[2.75rem_repeat(31,minmax(0,1fr))] sm:gap-1">
              <span className="text-xs text-muted sm:text-sm">{formatDate(`${year}-${month}-01`, { month: "short" })}</span>
              {Array.from({ length: daysInMonth(year, m + 1) }, (_, d) => {
                const date = `${year}-${month}-${String(d + 1).padStart(2, "0")}`;
                const ramadan = ramadanStart && ramadanEnd && date >= ramadanStart && date <= ramadanEnd;
                const tone = date === today ? "bg-accent ring-2 ring-accent ring-offset-2 ring-offset-surface" : date < today ? "bg-field" : "bg-line";
                return <span key={date} title={formatDate(date)} className={`h-3 rounded-[3px] sm:h-4 ${tone} ${ramadan ? "border-b-[3px] border-accent" : ""}`} />;
              })}
            </div>
          );
        })}
      </div>
      <p className="mt-4 text-sm text-muted">
        {yearStatus(today, year).phase === "during" ? "Stronger squares have passed and today is outlined." : "One square for each day of the year."}
        {ramadanStart && ramadanEnd && ` Ramadan is underlined, from ${formatDate(ramadanStart)} to ${formatDate(ramadanEnd)}.`}
      </p>
    </section>
  );
}

export function Overview() {
  const today = useToday();
  const settings = useSettings();
  const lastBackup = useLiveQuery(() => getMeta<string>(LAST_BACKUP_KEY));

  if (!today || !settings) return <p className="text-muted">Loading…</p>;

  const unset = [
    !settings.displayName && ["displayName", "Your name, for the greeting"],
    settings.gymWeeklyTarget === null && ["gymWeeklyTarget", "Weekly gym target"],
    settings.screenTimeTarget === null && ["screenTimeTarget", "Daily screen-time target"],
    !settings.ramadanStart && ["ramadanStart", "Ramadan dates, once confirmed locally"],
    settings.gradeScale.length === 0 && ["gradeScale", "Official AUC grade points"],
  ].filter((item): item is [string, string] => Array.isArray(item));

  return (
    <div className="space-y-6">
      <header>
        <h1>{greeting(new Date().getHours())}{settings.displayName && `, ${settings.displayName}`}</h1>
        <p className="mt-1 text-lg text-muted">{formatDate(today, { weekday: "long", day: "numeric", month: "long", year: "numeric" })}</p>
      </header>

      <YearMap today={today} settings={settings} />

      <div className="grid items-start gap-6 md:grid-cols-2">
        <section aria-labelledby="setup-heading">
          <h2 id="setup-heading">{unset.length ? "Still to set, whenever you're ready" : "Your settings are complete"}</h2>
          <ul className="mt-2 divide-y divide-line">
            {unset.map(([field, label]) => (
              <li key={field}>
                <Link href={`/settings/#${field}`} className="flex min-h-11 items-center py-2 underline decoration-field underline-offset-4 hover:decoration-2">{label}</Link>
              </li>
            ))}
          </ul>
        </section>
        <section aria-labelledby="backup-heading">
          <h2 id="backup-heading">Backup</h2>
          <p className="mt-2 mb-4 text-muted">
            {lastBackup ? `Last exported on ${formatDate(localDate(new Date(lastBackup)))}.` : "You haven't exported a backup from this browser yet."}{" "}
            Your records are stored only here.
          </p>
          <Link href="/settings/#data" className="btn">Go to backups</Link>
        </section>
      </div>
    </div>
  );
}
