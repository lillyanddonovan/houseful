import { parseDateOnly, toDateKey } from "@/lib/utils";

/**
 * Today's calendar writes a past completion at the same local time of day as
 * the moment it is logged, so the chosen date stays on that day when stored
 * as a timestamp and sorted alongside other completions.
 */
export function completionTimestampForKey(
  dateKey: string,
  reference = new Date(),
) {
  if (dateKey === toDateKey(reference)) return reference.toISOString();
  const day = parseDateOnly(dateKey);
  day.setHours(
    reference.getHours(),
    reference.getMinutes(),
    reference.getSeconds(),
    reference.getMilliseconds(),
  );
  return day.toISOString();
}

// Small clock skew between a phone and the server should not reject "today".
export const COMPLETION_FUTURE_TOLERANCE_MS = 15 * 60 * 1000;

export function completionTimestampError(
  value: string | null | undefined,
  reference = new Date(),
) {
  if (!value) return null;
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    return "Choose a valid completion day.";
  }
  if (parsed.getTime() > reference.getTime() + COMPLETION_FUTURE_TOLERANCE_MS) {
    return "Completions can only be added for today or earlier days.";
  }
  return null;
}
