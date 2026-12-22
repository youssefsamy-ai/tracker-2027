"use client";

import Link from "next/link";
import { useState } from "react";
import type { BackupData } from "@/lib/backup";
import { addDays } from "@/lib/dates";
import { finished, shortDate } from "@/lib/reports";
import type { WeekBlock } from "@/lib/year";
import { Card } from "./ui";

const TONES = ["var(--line)", "color-mix(in oklab, var(--accent) 30%, var(--surface))", "color-mix(in oklab, var(--accent) 52%, var(--surface))", "color-mix(in oklab, var(--accent) 76%, var(--surface))", "var(--accent)"];
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;
const range = (w: WeekBlock) => `${shortDate(w.start)} to ${shortDate(w.end)}`;
const describe = (w: WeekBlock) =>
  `Week ${w.number}, ${range(w)}: ${w.state === "future" ? "still to come" : w.level ? `${plural(w.tasks, "task")} completed, ${plural(w.checkIns, "habit check-in")}` : "nothing recorded"}`;

/** A square for every week. Weeks still to come are only outlined, so they never look unfinished. */
export function WeekGrid({ weeks, data, year }: { weeks: WeekBlock[]; data: BackupData; year: number }) {
  const [chosen, choose] = useState<number | null>(null);
  const [hovered, hover] = useState<number | null>(null);
  const shown = weeks.find((w) => w.number === (hovered ?? chosen)) ?? weeks.find((w) => w.state === "current") ?? weeks[0]!;
  const done = [
    ...finished(data, shown.dates),
    { label: "Goal steps completed", items: data.goals.flatMap((g) => g.milestones.filter((m) => m.doneDate && shown.dates.includes(m.doneDate)).map((m) => m.title)) },
  ].filter((g) => g.items.length);
  const last = shown.dates.at(-1)!;
  const review = data.reviews.find((r) => r.kind === "week" && r.start <= last && last <= addDays(r.start, 6));
  const words = review && [review.achievements, review.learned, review.struggles, review.improve].find((t) => t.trim());
  return (
    <Card title={`${weeks.length} weeks of ${year}`}>
      <div className="grid gap-x-8 gap-y-6 md:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <div>
          <div className="grid grid-cols-9 gap-1.5 sm:grid-cols-[repeat(13,minmax(0,1fr))]" onPointerLeave={() => hover(null)}>
            {weeks.map((w) => (
              <button
                key={w.number} type="button" aria-label={describe(w)} aria-pressed={chosen === w.number}
                onPointerEnter={(e) => e.pointerType === "mouse" && hover(w.number)} onFocus={() => hover(w.number)} onBlur={() => hover(null)} onClick={() => choose(w.number)}
                style={w.state === "future" ? undefined : { background: TONES[w.level] }}
                className={`aspect-square rounded-lg border-2 transition-transform hover:scale-110 ${w.state === "future" ? "border-line" : "border-transparent"} ${w.state === "current" ? "border-gold!" : ""} aria-pressed:border-ink!`}
              />
            ))}
          </div>
          <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 text-sm text-muted">
            <span className="flex items-center gap-1.5">Quieter {TONES.map((t) => <span key={t} aria-hidden className="size-3.5 rounded" style={{ background: t }} />)} Fuller</span>
            <span className="flex items-center gap-2"><span aria-hidden className="size-3.5 rounded border-2 border-gold" />This week</span>
            <span className="flex items-center gap-2"><span aria-hidden className="size-3.5 rounded border-2 border-line" />Still to come</span>
          </div>
        </div>
        <div className="min-h-52 md:border-l md:border-line md:pl-8">
          <h3 className="font-serif text-2xl">Week {shown.number}</h3>
          <p className="text-muted">{range(shown)}</p>
          {shown.state === "future" ? <p className="mt-4">Still to come.</p> : (
            <dl className="mt-4 flex flex-wrap gap-x-8 gap-y-3">
              <div><dt className="text-sm text-muted">Tasks completed</dt><dd className="font-serif text-2xl tabular-nums">{shown.tasks}</dd></div>
              <div><dt className="text-sm text-muted">Recorded habits done</dt><dd className="font-serif text-2xl tabular-nums">{shown.recorded ? `${Math.round((shown.checkIns / shown.recorded) * 100)}%` : "None yet"}</dd>{shown.recorded > 0 && <dd className="text-sm text-muted">{shown.checkIns} of {shown.recorded}</dd>}</div>
            </dl>
          )}
          {done.length > 0 && <ul className="mt-4 space-y-1 text-sm">{done.flatMap((g) => g.items.map((item) => <li key={g.label + item} className="break-words">{item} <span className="text-muted">({g.label.toLowerCase()})</span></li>)).slice(0, 5)}</ul>}
          {words && <p className="mt-4 line-clamp-3 font-serif text-lg break-words italic">{words}</p>}
          <p className="mt-3 text-sm"><Link className="link" href={`/reviews/#week-${last}`}>{words ? "Read this week's review" : "Open this week's review"}</Link></p>
        </div>
      </div>
    </Card>
  );
}
