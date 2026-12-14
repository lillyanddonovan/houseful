import type { FrequencyUnit } from "@/lib/types";
import { addDays, daysBetween, frequencyDays, toDateKey } from "@/lib/utils";

/**
 * Onboarding should feel like a routine, not a backlog. Whatever someone picks
 * is spread across the first month so a big selection never lands on one day.
 * The first week is capped at three jobs a day; after that the cap rises just
 * enough to finish the chosen jobs inside the month.
 */
export const FIRST_WEEK_DAYS = 7;
export const FIRST_WEEK_LIMIT = 3;
export const ROLLOUT_DAYS = 30;

export type RolloutCandidate = {
  lastCompletedAt: string | null;
  frequencyInterval: number | null;
  frequencyUnit: FrequencyUnit | null;
  points: number;
  /** A caller-supplied urgency score. Falls back to the rhythm calculation. */
  need?: number;
};

/** The most jobs that may be planned for a given day of the rollout. */
export function rolloutDayLimit(dayIndex: number, total: number) {
  if (dayIndex < FIRST_WEEK_DAYS) return FIRST_WEEK_LIMIT;
  const remaining = Math.max(0, total - FIRST_WEEK_DAYS * FIRST_WEEK_LIMIT);
  const daysLeft = ROLLOUT_DAYS - FIRST_WEEK_DAYS;
  return Math.max(FIRST_WEEK_LIMIT, Math.ceil(remaining / daysLeft));
}

/** Higher means the job has waited longer relative to its own rhythm. */
function needScore(candidate: RolloutCandidate, start: Date) {
  if (typeof candidate.need === "number") return candidate.need;
  if (!candidate.lastCompletedAt) return 0;
  const days = Math.max(
    0,
    daysBetween(
      toDateKey(new Date(candidate.lastCompletedAt)),
      toDateKey(start),
    ),
  );
  const cycle =
    frequencyDays(candidate.frequencyInterval, candidate.frequencyUnit) ?? 30;
  return days / cycle;
}

/**
 * Returns a due date for every candidate, in the same order as the input.
 * Most-needed jobs come first (oldest completion relative to their rhythm),
 * then bigger jobs, then the order they were picked in.
 */
export function rolloutDueDates(
  candidates: RolloutCandidate[],
  start = new Date(),
): string[] {
  if (candidates.length === 0) return [];

  const ranked = candidates
    .map((candidate, index) => ({
      candidate,
      index,
      need: needScore(candidate, start),
    }))
    .sort(
      (a, b) =>
        b.need - a.need ||
        b.candidate.points - a.candidate.points ||
        a.index - b.index,
    );

  const dates = new Array<string>(candidates.length);
  let dayIndex = 0;
  let usedToday = 0;

  for (const item of ranked) {
    while (usedToday >= rolloutDayLimit(dayIndex, candidates.length)) {
      dayIndex += 1;
      usedToday = 0;
    }
    dates[item.index] = toDateKey(addDays(start, dayIndex));
    usedToday += 1;
  }

  return dates;
}
