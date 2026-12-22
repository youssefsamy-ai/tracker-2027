"use client";

import Link from "next/link";
import { AREAS } from "@/lib/areas";
import type { Day } from "@/lib/hooks";
import { PRAYERS, type AreaId } from "@/lib/schema";
import { hrefOf } from "@/lib/sections";
import { activeSteps, quranMet, type Logs } from "@/lib/stats";
import { FinanceRow } from "./sections/finance";
import { CreatineRow, DayMovement, WeekFitness } from "./sections/fitness";
import { SelfCareRows } from "./sections/self-care";
import { DayReading, ScreenRow } from "./sections/well-being";
import { isRamadan, PrayerRows, QuranRow, TaraweehRow } from "./sections/worship";
import { AreaDot } from "./ui";

/** How much of a day's quick questions have an answer. Gym, runs and reading aren't daily, so they don't count here. */
export function recordedHabits(day: Day, logs: Logs) {
  const { date, settings } = day;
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
  return { recorded: answers.filter((a) => a !== null).length, total: answers.length };
}

function Group({ area, children }: { area: AreaId; children: React.ReactNode }) {
  return (
    <section aria-label={AREAS[area].label} className="card p-4 sm:p-5">
      <h3 className="mb-1 font-serif text-xl"><Link href={hrefOf(AREAS[area].slug)} className="inline-flex items-center gap-2.5 hover:underline hover:underline-offset-4"><AreaDot area={area} />{AREAS[area].label}</Link></h3>
      {children}
    </section>
  );
}

/** Every daily habit in one place. Everything saves as it's tapped. */
export function HabitBoard({ day, logs }: { day: Day; logs: Logs }) {
  return (
    <div className="grid items-start gap-5 lg:grid-cols-2">
      <div className="space-y-5">
        <Group area="deen">
          <PrayerRows day={day} logs={logs} />
          <div className="border-t border-line"><TaraweehRow day={day} logs={logs} /><QuranRow day={day} logs={logs} /></div>
        </Group>
        <Group area="finance"><FinanceRow day={day} logs={logs} /></Group>
      </div>
      <div className="space-y-5">
        <Group area="personal"><SelfCareRows day={day} logs={logs} /></Group>
        <Group area="mental"><ScreenRow day={day} logs={logs} /><DayReading day={day} /></Group>
        <Group area="health">
          <CreatineRow day={day} logs={logs} />
          <DayMovement day={day} />
          <div className="border-t border-line pt-4"><WeekFitness day={day} /></div>
        </Group>
      </div>
    </div>
  );
}
