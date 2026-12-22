"use client";

import { useState } from "react";
import { AreaHead, Card, Choice, DayNav, HabitRow, MonthNav, NotStarted, NumberInput, PageLoading, Row, saveDay, SummaryLine, TextInput } from "@/components/ui";
import { HabitLegend, habitMark, MonthCalendar } from "@/components/month-calendar";
import { dateRange, formatDate, monthDates, monthOf, type DateStr } from "@/lib/dates";
import { useDay, useLogs, type Day } from "@/lib/hooks";
import { PRAYERS, type Settings } from "@/lib/schema";
import { habitSummary, prayerCounts, quranMet, upTo, type Logs, type Prayer, type PrayerCounts } from "@/lib/stats";

export const PRAYER_NAMES: Record<Prayer, string> = { fajr: "Fajr", dhuhr: "Dhuhr", asr: "Asr", maghrib: "Maghrib", isha: "Isha" };
const STATUSES = [{ value: "onTime", label: "On time" }, { value: "late", label: "Late" }, { value: "missed", label: "Missed" }] as const;

export const isRamadan = (date: DateStr, s: Settings) => Boolean(s.ramadanStart && s.ramadanEnd && date >= s.ramadanStart && date <= s.ramadanEnd);

type Props = { day: Day; logs: Logs };

export function PrayerRows({ day, logs }: Props) {
  const log = logs.get(day.date);
  return (
    <div>
      {PRAYERS.map((prayer) => (
        <div key={prayer} className="grid min-h-14 grid-cols-[4.75rem_minmax(0,1fr)] items-center gap-2 border-b border-line py-1.5 last:border-b-0">
          <p className={prayer === "fajr" ? "font-semibold" : ""}>{PRAYER_NAMES[prayer]}</p>
          <Choice
            label={PRAYER_NAMES[prayer]}
            options={STATUSES}
            value={log?.prayers[prayer].status ?? null}
            onChange={(status) => saveDay(day.date, (l) => ({ prayers: { ...l.prayers, [prayer]: { ...l.prayers[prayer], status } } }))}
          />
        </div>
      ))}
    </div>
  );
}

export function QuranRow({ day, logs }: Props) {
  const log = logs.get(day.date);
  const goal = day.settings.quranDailyPages;
  return (
    <>
      <HabitRow
        label="Quran"
        hint={`At least ${goal} ${goal === 1 ? "page" : "pages"}`}
        value={log ? quranMet(log, goal) : null}
        // A page count that contradicts the tap is cleared rather than left to disagree.
        onChange={(done) => saveDay(day.date, (l) => ({ quranDone: done, quranPages: done !== null && quranMet(l, goal) === done ? l.quranPages : null }))}
      />
      <Row label="Pages read" hint="Optional">
        <NumberInput
          key={day.date} label="Quran pages read" unit="pages" max={604} value={log?.quranPages ?? null}
          onSave={(pages) => saveDay(day.date, { quranPages: pages, quranDone: pages === null ? null : pages >= goal })}
        />
      </Row>
    </>
  );
}

export function TaraweehRow({ day, logs }: Props) {
  if (!isRamadan(day.date, day.settings)) return null;
  return <HabitRow label="Taraweeh" hint="Ramadan" value={logs.get(day.date)?.taraweeh ?? null} onChange={(taraweeh) => saveDay(day.date, { taraweeh })} />;
}

function PrayerBar({ status }: { status: "onTime" | "late" | "missed" | null }) {
  if (status === "onTime") return <span className="h-4 w-1.5 rounded-sm bg-accent" />;
  if (status === "late") return <span className="h-4 w-1.5 rounded-sm border border-accent bg-linear-to-t from-accent from-50% to-transparent to-50%" />;
  if (status === "missed") return <span className="h-4 w-1.5 rounded-sm border border-field" />;
  return <span className="mb-1.5 size-1 rounded-full bg-field" />;
}

/** A few entries in a long period shouldn't read as none. */
const share = (count: number, total: number) => (!total ? "" : count > 0 && count / total < 0.005 ? "<1%" : `${Math.round((count / total) * 100)}%`);

export function Counts({ counts }: { counts: PrayerCounts }) {
  const rows = [["On time", counts.onTime, "onTime"], ["Late", counts.late, "late"], ["Missed", counts.missed, "missed"], ["Not recorded", counts.unrecorded, null]] as const;
  return (
    <dl className="grid grid-cols-2 gap-x-6 gap-y-3">
      {rows.map(([label, count, status]) => (
        <div key={label}>
          <dt className="flex items-center gap-2 text-sm text-muted"><span aria-hidden className="grid h-4 w-2 place-items-center"><PrayerBar status={status} /></span>{label}</dt>
          <dd className="text-xl font-semibold tabular-nums">
            {count} <span className="text-sm font-normal text-muted">{share(count, counts.total)}</span>
          </dd>
        </div>
      ))}
    </dl>
  );
}

export function WorshipPage() {
  const day = useDay();
  const logs = useLogs();
  const [chosenMonth, setMonth] = useState<string | null>(null);
  if (!day) return <PageLoading />;
  const { settings, today, date } = day;
  const month = chosenMonth?.startsWith(`${settings.year}-`) ? chosenMonth : monthOf(date);
  const dates = monthDates(month);
  const elapsed = upTo(dates, today).length;
  const log = logs.get(date);
  const fajr = prayerCounts(logs, dates, today, ["fajr"]);
  const { ramadanStart, ramadanEnd } = settings;
  const ramadan = ramadanStart && ramadanEnd ? dateRange(ramadanStart, ramadanEnd) : null;
  const pages = upTo(dates, today).reduce((sum, d) => sum + (logs.get(d)?.quranPages ?? 0), 0);
  const quran = (l: Parameters<typeof quranMet>[0]) => quranMet(l, settings.quranDailyPages);

  return (
    <div className="space-y-6">
      <AreaHead area="deen">Prayer, Quran and, in its month, Ramadan.</AreaHead>
      {!day.open ? <NotStarted year={settings.year} /> : (
        <Card title={formatDate(date, { weekday: "long", day: "numeric", month: "long" })} action={<DayNav day={day} />}>
          <div className="grid gap-x-10 gap-y-4 lg:grid-cols-2">
            <div>
              <PrayerRows day={day} logs={logs} />
              <details>
                <summary className="min-h-11 content-center text-sm underline underline-offset-4">Prayer notes</summary>
                {PRAYERS.map((prayer) => (
                  <TextInput key={`${date}-${prayer}`} label={`${PRAYER_NAMES[prayer]} note`} value={log?.prayers[prayer].note ?? ""}
                    onSave={(note) => saveDay(date, (l) => ({ prayers: { ...l.prayers, [prayer]: { ...l.prayers[prayer], note } } }))} />
                ))}
              </details>
            </div>
            <div>
              <TaraweehRow day={day} logs={logs} />
              <QuranRow day={day} logs={logs} />
              <TextInput key={date} label="Surah or reading notes" rows={2} value={log?.quranNote ?? ""} onSave={(quranNote) => saveDay(date, { quranNote })} />
            </div>
          </div>
        </Card>
      )}

      <Card title="Month" action={<MonthNav month={month} setMonth={setMonth} year={settings.year} />}>
        <div className="grid gap-8 lg:grid-cols-2">
          <div>
            <h3 className="mb-2 font-medium">Five daily prayers</h3>
            <MonthCalendar month={month} day={day} mark={(d) => {
              const prayers = logs.get(d)?.prayers;
              const statusOf = (p: Prayer) => prayers?.[p].status ?? null;
              return {
                node: <span className="flex items-end gap-0.5">{PRAYERS.map((p) => <PrayerBar key={p} status={statusOf(p)} />)}</span>,
                text: PRAYERS.map((p) => `${PRAYER_NAMES[p]} ${STATUSES.find((s) => s.value === statusOf(p))?.label.toLowerCase() ?? "not recorded"}`).join(", "),
              };
            }} />
            <p className="mt-3 text-sm text-muted">Each day shows Fajr to Isha, left to right.</p>
          </div>
          <div className="space-y-6">
            <div>
              <h3 className="mb-1 text-lg font-semibold">Fajr on time</h3>
              <p className="font-serif text-3xl tabular-nums">{elapsed ? `${fajr.onTime} of ${elapsed} days` : "This month hasn't started"}</p>
              {elapsed > 0 && <div className="mt-3"><Counts counts={fajr} /></div>}
            </div>
            <div className="border-t border-line pt-5">
              <h3 className="mb-3 font-medium">All five prayers</h3>
              <Counts counts={prayerCounts(logs, dates, today)} />
            </div>
            <div className="border-t border-line pt-3">
              <SummaryLine label="Quran goal met" summary={habitSummary(logs, dates, today, quran)} />
              <p className="flex justify-between py-2.5"><span>Quran pages recorded</span><span className="font-semibold tabular-nums">{pages}</span></p>
            </div>
          </div>
        </div>
      </Card>

      <Card title="Quran this month">
        <MonthCalendar month={month} day={day} mark={(d) => { const l = logs.get(d); return habitMark(l ? quran(l) : null); }} />
        <HabitLegend />
      </Card>

      <Card title="Ramadan">
        {!ramadan ? (
          <p className="max-w-prose text-muted">Set the first and last day in Settings once they&apos;re confirmed locally. Taraweeh and a Ramadan summary will then appear here.</p>
        ) : (
          <>
            <p className="mb-4 text-muted">{formatDate(ramadanStart!)} to {formatDate(ramadanEnd!)}</p>
            {today < ramadanStart! ? <p>Taraweeh appears in your daily check-in on the first day.</p> : (
              <div className="space-y-4">
                <Counts counts={prayerCounts(logs, ramadan, today)} />
                <div>
                  <SummaryLine label="Quran goal met" summary={habitSummary(logs, ramadan, today, quran)} />
                  <SummaryLine label="Taraweeh" summary={habitSummary(logs, ramadan, today, (l) => l.taraweeh)} />
                </div>
              </div>
            )}
          </>
        )}
      </Card>
    </div>
  );
}
