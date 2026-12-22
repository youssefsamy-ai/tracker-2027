"use client";

import Link from "next/link";
import { BalanceDonut, ConsistencyLine } from "@/components/charts";
import { OverviewCards } from "@/components/overview";
import { Bars } from "@/components/trend-chart";
import { AreaDot, Card, PageLoading, Ring } from "@/components/ui";
import { WeekGrid } from "@/components/week-grid";
import type { BackupData } from "@/lib/backup";
import { addDays, dateRange, formatDate } from "@/lib/dates";
import { goalProgress } from "@/lib/goals";
import { useAllRows, useDay, type Day } from "@/lib/hooks";
import { weekDates, type Logs } from "@/lib/stats";
import { balance, buildYear, consistency, tasksOn, weekBlocks, yearNumbers } from "@/lib/year";

export function GlancePage() {
  const day = useDay();
  const data = useAllRows();
  if (!day || !data) return <PageLoading />;
  return <Glance day={day} data={data} />;
}

function Glance({ day, data }: { day: Day; data: BackupData }) {
  const { settings, today } = day;
  const logs: Logs = new Map(data.dailyLogs.map((l) => [l.date, l]));
  const year = buildYear(data, logs, settings, today);
  const n = yearNumbers(year, data, logs, settings);
  const stats: [number, string][] = [
    [n.tasks, "tasks completed"], [n.checkIns, "habit check-ins"], [n.daysShownUp, "days I showed up"], [n.books, "books completed"],
    [n.courses, "online courses completed"], [n.applied, "opportunities applied to"], [n.milestones, "research milestones"],
    [n.streak.days, n.streak.days ? `days in a row: ${n.streak.label.toLowerCase()}` : "days in my longest streak"],
  ];
  const empty = stats.every(([value]) => value === 0);
  const week = weekDates(today, settings.weekStart);
  const last30 = consistency(year, dateRange(addDays(day.max, -29), day.max));
  const recorded = last30.reduce((sum, d) => sum + d.recorded, 0);
  const done = last30.reduce((sum, d) => sum + d.done, 0);
  const goals = data.goals.filter((g) => !g.archived);

  return (
    <div className="space-y-6">
      <header className="pb-2">
        <h1 className="sm:text-6xl">{settings.year} <em>The year I&apos;m building.</em></h1>
        <p className="mt-3 max-w-prose font-serif text-xl">{settings.vision}</p>
      </header>

      <section aria-labelledby="numbers" className="card p-4 sm:p-6">
        <h2 id="numbers">My {settings.year} at a glance</h2>
        <dl className="mt-4 grid grid-cols-2 gap-x-6 gap-y-5 sm:grid-cols-4">
          {stats.map(([value, label]) => <div key={label} className="flex flex-col-reverse justify-end"><dt className="text-sm text-muted">{label}</dt><dd className="figure">{value.toLocaleString("en-GB")}</dd></div>)}
        </dl>
        {empty && <p className="mt-5 border-t border-line pt-4 text-muted">{day.open ? <>These fill in from what you record. <Link href="/today/" className="link py-0 text-ink">Start with today</Link></> : `These begin counting on 1 January ${settings.year}. You can plan ahead and set up your goals now.`}</p>}
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card title="Tasks done this week">
          {day.open ? <Bars unit="tasks" points={week.map((d) => ({ key: d, label: formatDate(d, { weekday: "short" }), title: formatDate(d, { weekday: "long", day: "numeric", month: "long" }), value: d > today || !year.days.has(d) ? null : tasksOn(year, d) }))} />
            : <p className="text-muted">Each day&apos;s completed tasks will stand here once {settings.year} begins.</p>}
        </Card>
        <Card title="Habits, last 30 days" action={recorded > 0 && <p className="text-sm text-muted"><span className="font-serif text-2xl text-ink">{Math.round((done / recorded) * 100)}%</span> of {recorded} recorded</p>}>
          {recorded ? <ConsistencyLine points={last30} /> : <p className="text-muted">Your line starts with the first habit you record. Days you leave blank stay blank.</p>}
        </Card>
      </div>

      <WeekGrid weeks={weekBlocks(year, settings.year, settings.weekStart, today)} data={data} year={settings.year} />

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <Card title="Goals of the year" action={<Link href="/goals/" className="link">All goals</Link>}>
          {goals.length ? (
            <ul className="grid gap-x-8 sm:grid-cols-2">
              {goals.map((g) => {
                const p = goalProgress(g);
                return (
                  <li key={g.id}>
                    <Link href={`/goals/#${g.id}`} className="flex min-h-18 items-center gap-4 rounded-2xl p-2 transition-colors hover:bg-accent-soft">
                      <Ring value={p.value} size={48} label={`${Math.round(p.value * 100)}% complete`} />
                      <span className="min-w-0"><span className="block leading-snug font-medium break-words">{g.title}</span><span className="flex items-center gap-2 text-sm text-muted"><AreaDot area={g.area} />{g.completedDate ? "Complete" : `${p.done} of ${p.total} steps`}</span></span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          ) : <p className="text-muted">No active goals. <Link href="/goals/" className="link py-0 text-ink">Add one</Link></p>}
        </Card>
        <Card title="Life balance"><BalanceDonut items={balance(year)} /></Card>
      </div>

      <h2 className="pt-6 text-3xl sm:text-3xl">What&apos;s next</h2>
      <OverviewCards day={day} logs={logs} />
    </div>
  );
}
