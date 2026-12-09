"use client";

import { useSyncExternalStore } from "react";

/**
 * How much time the household has for housework on a given day. It is set once
 * on the Rooms tab and read by the Calendar, so the two never disagree.
 */
export const PLAN_WINDOW_OPTIONS = [15, 30, 45, 60] as const;

export const DEFAULT_PLAN_MINUTES = 60;
const STORAGE_KEY = "houseful.planMinutes";

const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  const onStorage = (event: StorageEvent) => {
    if (event.key === STORAGE_KEY) listener();
  };
  window.addEventListener("storage", onStorage);
  window.addEventListener("focus", listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
    window.removeEventListener("focus", listener);
  };
}

export function readPlanWindow(): number | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const value = Number(raw);
    return (PLAN_WINDOW_OPTIONS as readonly number[]).includes(value)
      ? value
      : null;
  } catch {
    return null;
  }
}

export function writePlanWindow(minutes: number | null) {
  if (typeof window === "undefined") return;
  try {
    if (minutes === null) window.localStorage.removeItem(STORAGE_KEY);
    else window.localStorage.setItem(STORAGE_KEY, String(minutes));
  } catch {
    // Private browsing can refuse storage; the app still works for this visit.
  }
  for (const listener of listeners) listener();
}

/** The shared daily window, kept in sync across tabs and route changes. */
export function usePlanWindow(): number | null {
  return useSyncExternalStore(subscribe, readPlanWindow, () => null);
}

export function planWindowLabel(minutes: number | null) {
  if (minutes === null) return "the whole plan";
  return `${minutes} min a day`;
}
