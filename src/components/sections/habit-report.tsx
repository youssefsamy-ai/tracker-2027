"use client";

import { useState } from "react";
import { HabitLegend, habitMark, MonthCalendar } from "@/components/month-calendar";
import { Card, MonthNav, SummaryLine } from "@/components/ui";
import { monthDates, monthOf } from "@/lib/dates";
import type { Day } from "@/lib/hooks";
import { habitSummary, weekDates, type Logs, type Pick } from "@/lib/stats";

/** Calendar with weekly and monthly totals for one daily habit. */
export function HabitReport({ title, day, logs, pick }: { title: string; day: Day; logs: Logs; pick: Pick }) {
  const [chosen, setMonth] = useState<string | null>(null);
  const { settings, today, date } = day;
  const month = chosen?.startsWith(`${settings.year}-`) ? chosen : monthOf(date);
  return (
    <Card title={title} action={<MonthNav month={month} setMonth={setMonth} year={settings.year} />}>
      <div className="grid gap-6 lg:grid-cols-2">
        <div>
          <MonthCalendar month={month} day={day} mark={(d) => { const log = logs.get(d); return habitMark(log ? pick(log) : null); }} />
          <HabitLegend />
        </div>
        <div>
          <SummaryLine label="Week of the selected day" summary={habitSummary(logs, weekDates(date, settings.weekStart), today, pick)} />
          <SummaryLine label="Month shown" summary={habitSummary(logs, monthDates(month), today, pick)} />
        </div>
      </div>
    </Card>
  );
}
