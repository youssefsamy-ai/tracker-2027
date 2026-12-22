"use client";

import Link from "next/link";
import { formatDate } from "@/lib/dates";
import type { Day } from "@/lib/hooks";
import { PRAYERS } from "@/lib/schema";
import { activeSteps, quranMet, type Logs } from "@/lib/stats";
import { FinanceRow } from "./sections/finance";
import { CreatineRow, DayMovement } from "./sections/fitness";
import { SelfCareRows } from "./sections/self-care";
import { DayReading, ScreenRow } from "./sections/well-being";
import { isRamadan, PrayerRows, QuranRow, TaraweehRow } from "./sections/worship";
import { Card, DayNav, NotStarted, Progress, saveDay, TextInput } from "./ui";

function Group({ title, href, children }: { title: string; href: string; children: React.ReactNode }) {
  return (
    <div>
      <h3 className="mb-1 font-semibold"><Link href={href} className="hover:underline hover:underline-offset-4">{title}</Link></h3>
      {children}
    </div>
  );
}

/** The whole day on one card. Everything saves as it's tapped. */
export function CheckIn({ day, logs }: { day: Day; logs: Logs }) {
  const { date, settings } = day;
  if (!day.open) return <Card title="Daily check-in"><NotStarted year={settings.year} /></Card>;
  const log = logs.get(date);
  const answers = [
    ...PRAYERS.map((p) => log?.prayers[p].status ?? null),
    log ? quranMet(log, settings.quranDailyPages) : null,
    ...(isRamadan(date, settings) ? [log?.taraweeh ?? null] : []),
    log?.creatine ?? null,
    log?.financeLogged ?? null,
    log?.screenMinutes ?? null,
    ...activeSteps(settings).map((s) => log?.selfCare[s.id] ?? null),
  ];
  const recorded = answers.filter((a) => a !== null).length;
  return (
    <Card title={day.isToday ? "Today's check-in" : `Check-in for ${formatDate(date, { weekday: "long", day: "numeric", month: "long" })}`} action={<DayNav day={day} />}>
      <Progress label="Recorded" value={recorded} max={answers.length} />
      <div className="mt-6 grid gap-x-10 gap-y-7 lg:grid-cols-2">
        <Group title="Worship" href="/islamic-practice/">
          <PrayerRows day={day} logs={logs} />
          <div className="border-t border-line"><TaraweehRow day={day} logs={logs} /><QuranRow day={day} logs={logs} /></div>
        </Group>
        <Group title="Self-care" href="/self-care/">
          <SelfCareRows day={day} logs={logs} />
        </Group>
        <Group title="Body and finances" href="/fitness/">
          <CreatineRow day={day} logs={logs} />
          <FinanceRow day={day} logs={logs} />
          <DayMovement day={day} />
        </Group>
        <Group title="Mind" href="/well-being/">
          <ScreenRow day={day} logs={logs} />
          <DayReading day={day} />
          <TextInput key={date} label="Short reflection (optional)" rows={2} value={log?.reflection ?? ""} onSave={(reflection) => saveDay(date, { reflection })} />
        </Group>
      </div>
      <p className="mt-5 text-sm text-muted">Saved as you go. Tap a choice again to clear it.</p>
    </Card>
  );
}
