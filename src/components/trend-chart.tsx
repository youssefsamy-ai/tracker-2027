"use client";

import { useState } from "react";
import type { DateStr, MonthStr } from "@/lib/dates";
import { withUnit } from "@/lib/reports";
import { trend, type Point, type Span } from "@/lib/stats";
import { MonthNav } from "./ui";

const number = (n: number) => n.toLocaleString("en-GB", { maximumFractionDigits: 1 });

/** A round axis top at or above the largest value. */
function axisTop(max: number) {
  const step = 10 ** Math.floor(Math.log10(max || 1));
  return [1, 2, 2.5, 5, 10].map((m) => m * step).find((top) => top >= max) ?? max;
}

export function Bars({ points, unit, target = null }: { points: Point[]; unit: string; target?: number | null }) {
  const [active, setActive] = useState<string | null>(null);
  const top = axisTop(Math.max(1, target ?? 0, ...points.map((p) => p.value ?? 0)));
  const shown = points.find((p) => p.key === active);
  const describe = (p: Point) => `${p.title}: ${p.value === null ? "not recorded" : `${withUnit(p.value, unit)}${p.note ? ` (${p.note})` : ""}`}`;
  const every = points.length > 12 ? 5 : points.length > 6 ? 2 : 1;
  return (
    <div>
      <p aria-live="polite" className="min-h-6 text-sm text-muted">{shown ? describe(shown) : "Point to a bar, or tab through them, to see its value."}</p>
      <div className="mt-2 grid grid-cols-[2.5rem_1fr] gap-2">
        <div aria-hidden className="flex h-44 flex-col justify-between text-right text-xs text-muted tabular-nums">
          <span>{number(top)}</span><span>{number(top / 2)}</span><span>0</span>
        </div>
        <div>
          <div className="relative flex h-44 items-end border-b border-field" onPointerLeave={() => setActive(null)}>
            <div aria-hidden className="absolute inset-x-0 top-0 border-t border-line" />
            <div aria-hidden className="absolute inset-x-0 top-1/2 border-t border-line" />
            {points.map((p) => (
              <button
                key={p.key}
                type="button"
                aria-label={describe(p)}
                tabIndex={p.value === null ? -1 : 0}
                onPointerEnter={() => setActive(p.key)}
                onFocus={() => setActive(p.key)}
                onClick={() => setActive(p.key)}
                className="relative z-[1] flex h-full min-w-0 flex-1 items-end justify-center px-px hover:bg-accent-soft"
              >
                {p.value !== null && <span className="w-full max-w-6 rounded-t bg-accent" style={{ height: `max(2px, ${(p.value / top) * 100}%)` }} />}
              </button>
            ))}
            {target !== null && <div aria-hidden className="pointer-events-none absolute inset-x-0 z-[2] border-t-2 border-dashed border-ink" style={{ bottom: `${(target / top) * 100}%` }} />}
          </div>
          <div aria-hidden className="mt-1 flex text-xs text-muted">
            {points.map((p, i) => <span key={p.key} className="min-w-0 flex-1 text-center whitespace-nowrap"><span className="inline-block w-0"><span className="inline-block -translate-x-1/2">{i % every === 0 ? p.label : ""}</span></span></span>)}
          </div>
        </div>
      </div>
      {target !== null && <p className="mt-3 flex items-center gap-2 text-sm text-muted"><span aria-hidden className="w-6 border-t-2 border-dashed border-ink" />Your target: {number(target)} {unit} per day</p>}
      <details className="mt-3">
        <summary className="min-h-11 content-center text-sm underline underline-offset-4">Show as a table</summary>
        <table className="w-full max-w-sm text-sm">
          <thead><tr className="border-b border-line text-left"><th className="py-1 font-semibold">Period</th><th className="text-right font-semibold">{unit}</th></tr></thead>
          <tbody>
            {points.filter((p) => p.value !== null).map((p) => <tr key={p.key} className="border-b border-line"><td className="py-1">{p.title}{p.note && <span className="block text-muted">{p.note}</span>}</td><td className="text-right tabular-nums">{number(p.value!)}</td></tr>)}
            {points.every((p) => p.value === null) && <tr><td colSpan={2} className="py-1 text-muted">Nothing recorded in this period.</td></tr>}
          </tbody>
        </table>
      </details>
    </div>
  );
}

export function TrendChart({ name, values, unit, combine, target = null, year, anchor, weekStart }: {
  name: string; values: Map<DateStr, number>; unit: string; combine: "average" | "sum"; target?: number | null;
  year: number; anchor: DateStr; weekStart: number;
}) {
  const [span, setSpan] = useState<Span>("day");
  const [month, setMonth] = useState<MonthStr>(anchor.slice(0, 7));
  const shownMonth = month.startsWith(`${year}-`) ? month : anchor.slice(0, 7);
  const labels: Record<Span, string> =
    combine === "sum" ? { day: "Daily", week: "Weekly total", month: "Monthly total" } : { day: "Daily", week: "Weekly average", month: "Monthly average" };
  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <select className="field w-auto!" aria-label={`${name}: view by`} value={span} onChange={(e) => setSpan(e.target.value as Span)}>
          {(["day", "week", "month"] as const).map((s) => <option key={s} value={s}>{labels[s]}</option>)}
        </select>
        {span === "day" && <MonthNav month={shownMonth} setMonth={setMonth} year={year} />}
      </div>
      <Bars points={trend(values, span, combine, { month: shownMonth, year, anchor, weekStart })} unit={unit} target={span === "day" || combine === "average" ? target : null} />
      {span !== "day" && combine === "average" && <p className="mt-2 text-sm text-muted">Averages use recorded days only.</p>}
    </div>
  );
}
