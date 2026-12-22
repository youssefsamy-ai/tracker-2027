"use client";

import Link from "next/link";
import { useState } from "react";
import { AREAS } from "@/lib/areas";
import { formatDate, type DateStr } from "@/lib/dates";
import type { AreaId } from "@/lib/schema";
import { AreaDot } from "./ui";
import { hrefOf } from "@/lib/sections";

type DayRate = { date: DateStr; done: number; recorded: number; rate: number | null };
const day = (d: DateStr) => formatDate(d, { weekday: "short", day: "numeric", month: "short" });

/** One point per day. Days without entries leave a gap in the line instead of dropping to zero. */
export function ConsistencyLine({ points }: { points: DayRate[] }) {
  const [active, setActive] = useState<number | null>(null);
  const [W, H] = [600, 150];
  const x = (i: number) => ((i + 0.5) / points.length) * W;
  const y = (rate: number) => 8 + (1 - rate) * (H - 16);
  const runs: number[][] = [];
  points.forEach((p, i) => {
    if (p.rate === null) return;
    if (i && points[i - 1]!.rate !== null) runs.at(-1)!.push(i);
    else runs.push([i]);
  });
  const line = (run: number[]) => run.map((i, n) => `${n ? "L" : "M"} ${x(i)} ${y(points[i]!.rate!)}`).join(" ");
  const shown = active === null ? undefined : points[active];
  const text = (p: DayRate) => `${day(p.date)}: ${p.rate === null ? "nothing recorded" : `${Math.round(p.rate * 100)}%, ${p.done} of ${p.recorded}`}`;
  const move = (step: number) => setActive((a) => Math.max(0, Math.min(points.length - 1, (a ?? points.length) + step)));
  return (
    <div>
      <div
        className="relative rounded-lg" tabIndex={0} role="slider" aria-label="Day on the habit chart" aria-valuemin={1} aria-valuemax={points.length} aria-valuenow={(active ?? points.length - 1) + 1} aria-valuetext={text(points[active ?? points.length - 1]!)}
        onPointerMove={(e) => { const box = e.currentTarget.getBoundingClientRect(); setActive(Math.max(0, Math.min(points.length - 1, Math.floor(((e.clientX - box.left) / box.width) * points.length)))); }}
        onPointerLeave={() => setActive(null)} onBlur={() => setActive(null)}
        onKeyDown={(e) => { const step = { ArrowLeft: -1, ArrowRight: 1, Home: -points.length, End: points.length }[e.key]; if (step) { e.preventDefault(); move(step); } }}
      >
        <svg viewBox={`0 0 ${W} ${H}`} className="h-36 w-full" preserveAspectRatio="none" aria-hidden>
          <defs><linearGradient id="habit-fill" x1="0" x2="0" y1="0" y2="1"><stop stopColor="var(--accent)" stopOpacity="0.35" /><stop offset="1" stopColor="var(--accent)" stopOpacity="0" /></linearGradient></defs>
          {[0, 0.5, 1].map((r) => <line key={r} x1="0" x2={W} y1={y(r)} y2={y(r)} stroke="var(--line)" vectorEffect="non-scaling-stroke" />)}
          {runs.map((run) => (
            <g key={run[0]}>
              {run.length > 1 && <path d={`${line(run)} L ${x(run.at(-1)!)} ${H} L ${x(run[0]!)} ${H} Z`} fill="url(#habit-fill)" />}
              {/* A lone day is a dot: a zero-length line with round ends. */}
              <path d={run.length > 1 ? line(run) : `${line(run)} l 0.01 0`} fill="none" stroke="var(--accent)" strokeWidth={run.length > 1 ? 2 : 8} strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
            </g>
          ))}
          {active !== null && <line x1={x(active)} x2={x(active)} y1="0" y2={H} stroke="var(--field)" vectorEffect="non-scaling-stroke" />}
          {shown?.rate != null && <path d={`M ${x(active!)} ${y(shown.rate)} l 0.01 0`} stroke="var(--ink)" strokeWidth="9" strokeLinecap="round" vectorEffect="non-scaling-stroke" />}
        </svg>
      </div>
      <p className="mt-1 flex justify-between text-xs text-muted" aria-hidden><span>{day(points[0]!.date)}</span><span>{day(points.at(-1)!.date)}</span></p>
      <p className="mt-2 min-h-5 text-sm text-muted" aria-hidden>{shown ? text(shown) : "Point to a day to see it."}</p>
    </div>
  );
}

/** Where the active days went. The list carries the names and numbers; the ring shows the shape. */
export function BalanceDonut({ items }: { items: { area: AreaId; days: number }[] }) {
  const sum = items.reduce((n, i) => n + i.days, 0);
  const top = items.reduce((a, b) => (b.days > a.days ? b : a));
  const r = 40;
  const length = 2 * Math.PI * r;
  const parts = items.filter((i) => i.days).map((i, n, all) => ({ ...i, start: (all.slice(0, n).reduce((t, a) => t + a.days, 0) / sum) * length, size: (i.days / sum) * length }));
  const gap = parts.length > 1 ? 1.6 : 0;
  return (
    <div>
      <div className="relative mx-auto size-44">
        <svg viewBox="0 0 100 100" className="-rotate-90" aria-hidden>
          <circle cx="50" cy="50" r={r} fill="none" stroke="var(--line)" strokeWidth={sum ? 0 : 9} />
          {parts.map((p) => <circle key={p.area} cx="50" cy="50" r={r} fill="none" stroke={AREAS[p.area].color} strokeWidth="9" strokeDasharray={`${Math.max(0.5, p.size - gap)} ${length}`} strokeDashoffset={-p.start - gap / 2} />)}
        </svg>
        <p className="absolute inset-0 grid place-content-center px-9 text-center text-sm">{sum ? <><span className="text-muted">Most days</span><span className="font-serif text-lg leading-tight">{AREAS[top.area].label}</span></> : <span className="text-muted">Nothing recorded yet</span>}</p>
      </div>
      <ul className="mt-5 text-sm">
        {items.map((i) => (
          <li key={i.area}><Link href={hrefOf(AREAS[i.area].slug)} className="flex min-h-8 items-center gap-2.5 rounded-full px-2 hover:bg-accent-soft"><AreaDot area={i.area} /><span className="flex-1">{AREAS[i.area].label}</span><span className="text-muted tabular-nums">{i.days} {i.days === 1 ? "day" : "days"}</span></Link></li>
        ))}
      </ul>
    </div>
  );
}
