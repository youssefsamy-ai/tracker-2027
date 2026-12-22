"use client";

import { useEffect, useState } from "react";
import { PageLoading } from "@/components/ui";
import { useAllRows, useDay } from "@/lib/hooks";
import type { Logs } from "@/lib/stats";
import { Review, type Period } from "./review";

const PAGES = { week: "Week", month: "Month", year: "Year" } as const;

/** "#week-2027-01-10" opens the review that contains that day. */
function fromHash(): { period: Period; date: string } | null {
  const match = /^#(week|month)-(\d{4}-\d{2}-\d{2})$/.exec(location.hash);
  return match ? { period: match[1] as Period, date: match[2]! } : null;
}

export function ReviewsPage() {
  const day = useDay();
  const data = useAllRows();
  const [view, setView] = useState<{ period: Period; date?: string }>({ period: "week" });
  useEffect(() => {
    const go = () => { const target = fromHash(); if (target) setView(target); };
    go();
    addEventListener("hashchange", go);
    return () => removeEventListener("hashchange", go);
  }, []);
  if (!day || !data) return <PageLoading />;
  const logs: Logs = new Map(data.dailyLogs.map((l) => [l.date, l]));
  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <h1>Looking <em>back</em></h1>
        <div role="group" aria-label="Review by" className="flex gap-2">
          {(Object.keys(PAGES) as Period[]).map((p) => <button key={p} className="chip" aria-pressed={p === view.period} onClick={() => setView({ period: p })}>{PAGES[p]}</button>)}
        </div>
      </header>
      <Review key={`${view.period}-${view.date ?? ""}`} period={view.period} initial={view.date} day={day} data={data} logs={logs} />
    </div>
  );
}
