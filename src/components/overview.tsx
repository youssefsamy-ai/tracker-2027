"use client";

import { useLiveQuery } from "dexie-react-hooks";
import Link from "next/link";
import { formatDate, localDate, monthDates, monthOf, yearMonths, yearStatus, type DateStr } from "@/lib/dates";
import { getMeta } from "@/lib/db";
import { LAST_BACKUP_KEY } from "@/lib/download";
import { useDay, useLogs, type Day } from "@/lib/hooks";
import { CARDS, orderedCards, PRAYERS, type CardId, type Settings } from "@/lib/schema";
import { activeSteps, habitSummary, quranMet, summarize, upTo, weekDates, withinScreenTarget, type Logs, type Prayer } from "@/lib/stats";
import { CheckIn } from "./check-in";
import { AcademicPriorities } from "./sections/academics";
import { WeekFitness } from "./sections/fitness";
import { UpcomingOpportunities } from "./sections/opportunities";
import { ResearchNext } from "./sections/research";
import { DentalSummary } from "./sections/self-care";
import { CurrentBooks } from "./sections/well-being";
import { isRamadan } from "./sections/worship";
import { Card, PageLoading, SummaryLine } from "./ui";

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

/** Every day of the year, one row per month. Filled days have a record. */
function YearMap({ day, logs }: { day: Day; logs: Logs }) {
  const { today, settings } = day;
  const { year, ramadanStart, ramadanEnd } = settings;
  const started = yearStatus(today, year).phase !== "before";
  const recorded = [...logs.keys()].filter((d) => d.startsWith(`${year}-`)).length;
  return (
    <Card title={yearSentence(today, year)}>
      <div aria-hidden className="space-y-[3px] sm:space-y-1">
        {yearMonths(year).map((month) => (
          <div key={month} className="grid grid-cols-[2rem_repeat(31,minmax(0,1fr))] items-center gap-[2px] sm:grid-cols-[2.75rem_repeat(31,minmax(0,1fr))] sm:gap-1">
            <span className="text-xs text-muted sm:text-sm">{formatDate(`${month}-01`, { month: "short" }).slice(0, 3)}</span>
            {monthDates(month).map((date) => {
              const tone = logs.has(date) ? "bg-accent" : date < today ? "bg-field/60" : "bg-line";
              const ring = date === today ? "ring-2 ring-ink ring-offset-2 ring-offset-surface" : "";
              const ramadan = isRamadan(date, settings) ? "border-b-[3px] border-ink" : "";
              return <span key={date} title={formatDate(date)} className={`h-3 rounded-[3px] sm:h-4 ${tone} ${ring} ${ramadan}`} />;
            })}
          </div>
        ))}
      </div>
      <p className="mt-4 text-sm text-muted">
        {started ? `${plural(recorded, "day")} with a record, shown in colour.` : "One square for each day of the year."}
        {ramadanStart && ramadanEnd && ` Ramadan is underlined, from ${formatDate(ramadanStart)} to ${formatDate(ramadanEnd)}.`}
      </p>
    </Card>
  );
}

function MonthSnapshot({ day, logs }: { day: Day; logs: Logs }) {
  const { settings, today, date } = day;
  const dates = monthDates(monthOf(date));
  const prayers = (names: readonly Prayer[]) =>
    summarize(upTo(dates, today).flatMap((d) => names.map((p) => {
      const status = logs.get(d)?.prayers[p].status ?? null;
      return status === null ? null : status === "onTime";
    })));
  const steps = activeSteps(settings);
  return (
    <div className="gap-x-10 lg:grid lg:grid-cols-2">
      <SummaryLine label="Fajr on time" summary={prayers(["fajr"])} />
      <SummaryLine label="All prayers on time" summary={prayers(PRAYERS)} />
      <SummaryLine label="Quran goal" summary={habitSummary(logs, dates, today, (l) => quranMet(l, settings.quranDailyPages))} />
      {settings.screenTimeTarget !== null && <SummaryLine label="Within screen-time target" summary={habitSummary(logs, dates, today, (l) => withinScreenTarget(l, settings.screenTimeTarget))} />}
      <SummaryLine label="Creatine" summary={habitSummary(logs, dates, today, (l) => l.creatine)} />
      <SummaryLine label="Finances recorded" summary={habitSummary(logs, dates, today, (l) => l.financeLogged)} />
      <SummaryLine label="Self-care steps" summary={summarize(upTo(dates, today).flatMap((d) => steps.map((s) => logs.get(d)?.selfCare[s.id] ?? null)))} />
    </div>
  );
}

function ScreenWeek({ day, logs }: { day: Day; logs: Logs }) {
  const { settings, date } = day;
  const minutes = weekDates(date, settings.weekStart).flatMap((d) => logs.get(d)?.screenMinutes ?? []);
  const average = minutes.length ? Math.round(minutes.reduce((a, b) => a + b, 0) / minutes.length) : null;
  return (
    <div>
      <p className="text-2xl font-bold tracking-tight">{average === null ? "Nothing recorded this week" : `${average} minutes a day`}</p>
      <p className="mt-1 text-muted">
        {average !== null && `Average of ${plural(minutes.length, "recorded day")} this week. `}
        {settings.screenTimeTarget === null
          ? <Link href="/settings/#screenTimeTarget" className="underline underline-offset-4">Set a daily target</Link>
          : `Your target is ${settings.screenTimeTarget} minutes.`}
      </p>
    </div>
  );
}

function Setup({ settings }: { settings: Settings }) {
  const lastBackup = useLiveQuery(() => getMeta<string>(LAST_BACKUP_KEY));
  const unset = [
    !settings.displayName && ["displayName", "Your name, for the greeting"],
    settings.gymWeeklyTarget === null && ["gymWeeklyTarget", "Weekly gym target"],
    settings.screenTimeTarget === null && ["screenTimeTarget", "Daily screen-time target"],
    !settings.ramadanStart && ["ramadanStart", "Ramadan dates, once confirmed locally"],
    settings.gradeScale.length === 0 && ["gradeScale", "Official AUC grade points"],
  ].filter((item): item is [string, string] => Array.isArray(item));
  return (
    <div>
      <p className="mb-3">
        {lastBackup ? `Last backup exported on ${formatDate(localDate(new Date(lastBackup)))}.` : "You haven't exported a backup from this browser yet."}{" "}
        <Link href="/settings/#data" className="underline underline-offset-4">Go to backups</Link>
      </p>
      {unset.length > 0 && <h3 className="font-medium">Still to set, whenever you&apos;re ready</h3>}
      <ul className="divide-y divide-line">
        {unset.map(([field, label]) => (
          <li key={field}><Link href={`/settings/#${field}`} className="flex min-h-11 items-center py-2 underline decoration-field underline-offset-4 hover:decoration-2">{label}</Link></li>
        ))}
      </ul>
    </div>
  );
}

export function Overview() {
  const day = useDay();
  const logs = useLogs();
  if (!day) return <PageLoading />;
  const { settings, today } = day;

  const cards: Record<CardId, React.ReactNode> = {
    academics: <Card title={CARDS.academics}><AcademicPriorities day={day} /></Card>,
    opportunities: <Card title={CARDS.opportunities}><UpcomingOpportunities day={day} /></Card>,
    research: <Card title={CARDS.research}><ResearchNext day={day} /></Card>,
    fitness: <Card title={CARDS.fitness}><WeekFitness day={day} /></Card>,
    reading: <Card title={CARDS.reading}><CurrentBooks day={day} /></Card>,
    screen: <Card title={CARDS.screen}><ScreenWeek day={day} logs={logs} /></Card>,
    dental: <Card title={CARDS.dental}><DentalSummary day={day} /></Card>,
    month: <Card title={formatDate(day.date, { month: "long", year: "numeric" })}><MonthSnapshot day={day} logs={logs} /></Card>,
    year: <YearMap day={day} logs={logs} />,
    setup: <Card title={CARDS.setup}><Setup settings={settings} /></Card>,
  };

  return (
    <div className="space-y-6">
      <header>
        <h1>{greeting(new Date().getHours())}{settings.displayName && `, ${settings.displayName}`}</h1>
        <p className="mt-1 text-lg text-muted">{formatDate(today, { weekday: "long", day: "numeric", month: "long", year: "numeric" })}</p>
      </header>
      <CheckIn day={day} logs={logs} />
      <div className="grid items-start gap-6 lg:grid-cols-2">
        {orderedCards(settings.cards).filter((c) => c.visible).map((c) => (
          <div key={c.id} className={c.id === "year" || c.id === "month" ? "lg:col-span-2" : ""}>{cards[c.id]}</div>
        ))}
      </div>
    </div>
  );
}
