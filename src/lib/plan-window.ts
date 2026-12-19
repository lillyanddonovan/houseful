/**
 * How much time the household has for housework on a given day. The value is
 * stored on the household record, so the Home screen and the weekly rhythm agree on
 * every device instead of each browser remembering its own number.
 *
 * `null` means "plan the whole day"; a number caps each day at that many
 * minutes. This module stays free of browser APIs so server components can use
 * the same list and labels.
 */
export const PLAN_WINDOW_OPTIONS = [15, 30, 45, 60] as const;

export const DEFAULT_PLAN_MINUTES = 60;

export function isPlanWindow(value: unknown): value is (typeof PLAN_WINDOW_OPTIONS)[number] {
  return (
    typeof value === "number" &&
    (PLAN_WINDOW_OPTIONS as readonly number[]).includes(value)
  );
}

/** Turn a stored or serialized value into a safe budget for the planner. */
export function normalizePlanMinutes(value: unknown): number | null {
  if (value === null || value === undefined || value === "") return null;
  const minutes = typeof value === "number" ? value : Number(value);
  return isPlanWindow(minutes) ? minutes : null;
}

export function planWindowLabel(minutes: number | null) {
  if (minutes === null || minutes === undefined) return "the whole plan";
  return `${minutes} min a day`;
}
