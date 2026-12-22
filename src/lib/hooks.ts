"use client";

import { useLiveQuery } from "dexie-react-hooks";
import { useSyncExternalStore } from "react";
import { localDate } from "./dates";
import { getSettings } from "./db";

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
