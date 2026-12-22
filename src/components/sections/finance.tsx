"use client";

import { Card, DayNav, HabitRow, NotStarted, PageLoading, saveDay, TextInput } from "@/components/ui";
import { formatDate } from "@/lib/dates";
import { useDay, useLogs, type Day } from "@/lib/hooks";
import type { Logs } from "@/lib/stats";
import { HabitReport } from "./habit-report";

export function FinanceRow({ day, logs }: { day: Day; logs: Logs }) {
  const app = day.settings.financeAppName;
  return (
    <HabitRow
      label="Finances recorded"
      hint={`All income and expenses in ${app || "your finance app"}`}
      value={logs.get(day.date)?.financeLogged ?? null}
      onChange={(financeLogged) => saveDay(day.date, { financeLogged })}
    />
  );
}

export function FinancePage() {
  const day = useDay();
  const logs = useLogs();
  if (!day) return <PageLoading />;
  return (
    <div className="space-y-6">
      <h1>Finance</h1>
      {!day.open ? <NotStarted year={day.settings.year} /> : (
        <Card title={formatDate(day.date, { weekday: "long", day: "numeric", month: "long" })} action={<DayNav day={day} />}>
          <FinanceRow day={day} logs={logs} />
          <TextInput key={day.date} label="Note (never enter passwords or account numbers)" value={logs.get(day.date)?.financeNote ?? ""} onSave={(financeNote) => saveDay(day.date, { financeNote })} />
        </Card>
      )}
      <HabitReport title="Recording habit" day={day} logs={logs} pick={(l) => l.financeLogged} />
      <Card title="Trading and investing study">
        <p className="max-w-prose text-muted">This learning tracker isn&apos;t built yet. It&apos;s planned for phase 3, together with Skills &amp; Learning.</p>
      </Card>
    </div>
  );
}
