"use client";

import { useSyncExternalStore } from "react";
import { z } from "zod";

let message = "";
const listeners = new Set<() => void>();

function setMessage(next: string) {
  message = next;
  listeners.forEach((l) => l());
}

export const errorText = (error: unknown) =>
  error instanceof z.ZodError ? (error.issues[0]?.message ?? "Check the values") : error instanceof Error ? error.message : String(error);

/** Shows a save failure wherever the user is. A failed save must never be silent. */
export const reportError = (error: unknown) => setMessage(`That wasn't saved. ${errorText(error)}`);
export const clearError = () => setMessage("");

export const useErrorMessage = () =>
  useSyncExternalStore((notify) => (listeners.add(notify), () => listeners.delete(notify)), () => message, () => "");
