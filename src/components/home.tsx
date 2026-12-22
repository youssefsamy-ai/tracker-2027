"use client";

import Link from "next/link";
import { formatDate, yearStatus } from "@/lib/dates";
import { useDay, useRows } from "@/lib/hooks";
import { PageLoading } from "./ui";
import { Wheel } from "./wheel";

export function greeting(hour: number) {
  if (hour >= 4 && hour < 12) return "Good morning";
  if (hour >= 12 && hour < 18) return "Good afternoon";
  return "Good evening";
}

export function Home() {
  const day = useDay();
  const goals = useRows("goals");
  if (!day) return <PageLoading />;
  const { settings, today } = day;
  const status = yearStatus(today, settings.year);
  const date = formatDate(today, { weekday: "long", day: "numeric", month: "long" });
  const where = status.phase === "before" ? `${settings.year} begins in ${status.daysUntil} ${status.daysUntil === 1 ? "day" : "days"}`
    : status.phase === "after" ? `${settings.year} is complete` : `Day ${status.dayNumber} of ${status.total}`;
  return (
    <div className="flex flex-col items-center gap-6 text-center">
      <header>
        <h1 className="sm:text-[2.75rem]">{greeting(new Date().getHours())}{settings.displayName && <>, <em>{settings.displayName}</em></>}</h1>
        <p className="mt-1.5 text-muted">{date}. {where}.</p>
      </header>
      <Wheel goals={goals} name={settings.appName} tagline={settings.tagline} />
      <p className="text-muted">Choose a part of your life, or start here.</p>
      <div className="flex flex-wrap justify-center gap-3">
        <Link href="/my-2027/" className="btn btn-primary px-7">Explore my {settings.year}</Link>
        <Link href="/today/" className="btn px-6">Open my day</Link>
      </div>
    </div>
  );
}
