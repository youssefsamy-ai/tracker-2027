"use client";

import { formatDate, monthDates, startOfWeek, addDays, daysBetween, type DateStr, type MonthStr } from "@/lib/dates";
import type { Day } from "@/lib/hooks";

export type Mark = { node: React.ReactNode; text: string };

/** Filled = done, ring = not done, dot = not recorded. Shape carries the meaning, not just colour. */
export function habitMark(value: boolean | null): Mark {
  if (value === true) return { node: <span className="size-4 rounded-full bg-accent" />, text: "done" };
  if (value === false) return { node: <span className="size-4 rounded-full border-2 border-field" />, text: "not done" };
  return { node: <span className="size-1 rounded-full bg-field" />, text: "not recorded" };
}

export function HabitLegend() {
  return (
    <ul className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-sm text-muted">
      {([["Done", true], ["Not done", false], ["Not recorded", null]] as const).map(([label, value]) => (
        <li key={label} className="flex items-center gap-2"><span aria-hidden className="grid w-4 place-items-center">{habitMark(value).node}</span>{label}</li>
      ))}
    </ul>
  );
}

/** Tap a day to edit it above. Future days stay blank. */
export function MonthCalendar({ month, day, mark }: { month: MonthStr; day: Day; mark: (date: DateStr) => Mark }) {
  const dates = monthDates(month);
  const first = dates[0]!;
  const weekStart = startOfWeek(first, day.settings.weekStart);
  const { ramadanStart, ramadanEnd } = day.settings;
  return (
    <div>
      <div aria-hidden className="grid grid-cols-7 text-center text-sm text-muted">
        {Array.from({ length: 7 }, (_, i) => <span key={i}>{formatDate(addDays(weekStart, i), { weekday: "short" })}</span>)}
      </div>
      <div className="mt-1 grid grid-cols-7 gap-1">
        {dates.map((date, i) => {
          const recordable = day.open && date >= day.min && date <= day.max;
          const { node, text } = recordable ? mark(date) : { node: null, text: "not yet" };
          const ramadan = Boolean(ramadanStart && ramadanEnd && date >= ramadanStart && date <= ramadanEnd);
          return (
            <button
              key={date}
              type="button"
              disabled={!recordable}
              aria-pressed={recordable && date === day.date}
              aria-label={`${formatDate(date, { day: "numeric", month: "long" })}${ramadan ? ", Ramadan" : ""}: ${text}`}
              onClick={() => day.setDate(date)}
              style={i === 0 ? { gridColumnStart: daysBetween(weekStart, first) + 1 } : undefined}
              className="flex min-h-13 min-w-0 flex-col items-center rounded-lg border border-transparent pt-1 enabled:hover:bg-accent-soft disabled:text-muted aria-pressed:border-accent aria-pressed:bg-accent-soft"
            >
              <span className={`text-xs tabular-nums ${ramadan ? "border-b-2 border-accent" : ""}`}>{i + 1}</span>
              <span aria-hidden className="grid flex-1 place-items-center">{node}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
