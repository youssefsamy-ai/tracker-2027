"use client";

import { useLiveQuery } from "dexie-react-hooks";
import { useState, useSyncExternalStore } from "react";
import { clampDate, localDate, type DateStr } from "./dates";
import { db, getSettings } from "./db";
import type { BackupData } from "./backup";
import { TABLES, type Rec, type Settings, type TableName } from "./schema";
import type { Logs } from "./stats";

/** undefined while loading */
export const useSettings = () => useLiveQuery(getSettings);

function watchClock(notify: () => void) {
  const timer = setInterval(notify, 30_000);
  document.addEventListener("visibilitychange", notify);
  return () => {
    clearInterval(timer);
    document.removeEventListener("visibilitychange", notify);
  };
}

/** Today on the user's clock, rolling over at midnight. null in the prebuilt HTML. */
export const useToday = () => useSyncExternalStore(watchClock, () => localDate(), () => null);

/** "09:05" on the user's clock. null in the prebuilt HTML. */
export const useClock = () => useSyncExternalStore(watchClock, () => new Date().toTimeString().slice(0, 5), () => null);

export type Day = {
  settings: Settings;
  today: DateStr;
  /** The day being viewed or edited. Never in the future, never outside the tracker year. */
  date: DateStr;
  setDate: (date: DateStr) => void;
  min: DateStr;
  max: DateStr;
  /** False until the tracker year begins. */
  open: boolean;
  isToday: boolean;
};

/** null while loading */
export function useDay(): Day | null {
  const settings = useSettings();
  const today = useToday();
  const [chosen, setDate] = useState<DateStr | null>(null);
  if (!settings || !today) return null;
  const min = `${settings.year}-01-01`;
  const yearEnd = `${settings.year}-12-31`;
  const max = clampDate(today, min, yearEnd);
  const date = clampDate(chosen ?? max, min, max);
  return { settings, today, date, setDate, min, max, open: today >= min, isToday: date === today };
}

const EMPTY: Logs = new Map();

/** Every daily log, by date. A year is at most 366 small rows. */
export const useLogs = (): Logs =>
  useLiveQuery(async () => new Map((await db.dailyLogs.toArray()).map((log) => [log.date, log]))) ?? EMPTY;

/** Ids are random, so without this a list would appear in an arbitrary order. */
const inOrderAdded = async <T extends TableName>(name: T) =>
  (await db.table<Rec<T>, string>(name).toArray()).sort((a, b) => a.createdAt.localeCompare(b.createdAt));

/** All rows of a table, oldest first; empty while loading. */
export function useRows<T extends TableName>(name: T): Rec<T>[] {
  return useLiveQuery(() => inOrderAdded(name), [name]) ?? NO_ROWS;
}
const NO_ROWS: never[] = [];

/** Every table at once, for views that span sections. undefined while loading. */
export const useAllRows = () =>
  useLiveQuery(async () =>
    Object.fromEntries(await Promise.all(TABLES.map(async (name) => [name, await inOrderAdded(name)]))) as BackupData);
