import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";
import type {
  FrequencyUnit,
  Household,
  HouseholdMember,
  HouseholdPulse,
  MemberStats,
  Task,
  TaskCategory,
  TaskFrequency,
  TaskHeat,
} from "@/lib/types";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function getInitials(name: string) {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}

export function firstName(name: string) {
  return name.trim().split(/\s+/)[0] || name;
}

export function pluralize(count: number, singular: string, plural?: string) {
  return count === 1 ? singular : (plural ?? `${singular}s`);
}

export function clamp(value: number, min: number, max: number) {
  return Math.min(Math.max(value, min), max);
}

export function percent(value: number, total: number) {
  if (total <= 0) return 0;
  return clamp(Math.round((value / total) * 100), 0, 100);
}

export function parseDateOnly(value: string) {
  const [year, month, day] = value.split("-").map(Number);
  return new Date(year, (month ?? 1) - 1, day ?? 1, 12, 0, 0, 0);
}

export function toDateKey(date: Date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function todayKey() {
  return toDateKey(new Date());
}

export function addDays(date: Date, days: number) {
  const next = new Date(date);
  next.setDate(next.getDate() + days);
  return next;
}

export function startOfWeek(date = new Date()) {
  const copy = new Date(date);
  copy.setHours(0, 0, 0, 0);
  const day = copy.getDay();
  const diff = day === 0 ? -6 : 1 - day;
  copy.setDate(copy.getDate() + diff);
  return copy;
}

export function startOfToday() {
  const now = new Date();
  now.setHours(0, 0, 0, 0);
  return now;
}

export function daysBetween(startKey: string, endKey: string) {
  const start = parseDateOnly(startKey);
  const end = parseDateOnly(endKey);
  return Math.round((end.getTime() - start.getTime()) / 86_400_000);
}

export function formatDate(
  value: string,
  options: Intl.DateTimeFormatOptions = {
    month: "short",
    day: "numeric",
  },
) {
  return new Intl.DateTimeFormat("en-GB", options).format(parseDateOnly(value));
}

export function formatDateTime(value: string) {
  return new Intl.DateTimeFormat("en-GB", {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date(value));
}

export function formatWeekday(date: Date) {
  return new Intl.DateTimeFormat("en-GB", { weekday: "short" }).format(date);
}

export function formatLongDate(date = new Date()) {
  return new Intl.DateTimeFormat("en-GB", {
    weekday: "long",
    day: "numeric",
    month: "long",
  }).format(date);
}

export function dueMeta(task: Task, reference = new Date()) {
  const effectiveDue = expectedDueDateKey(task) ?? task.due_date;
  if (!effectiveDue) {
    return { label: "No date", tone: "muted" as const, overdue: false };
  }

  const diff = daysBetween(toDateKey(reference), effectiveDue);
  if (diff < 0) {
    return {
      label: "Overdue",
      tone: "overdue" as const,
      overdue: true,
    };
  }
  if (diff === 0) {
    return { label: "Today", tone: "today" as const, overdue: false };
  }
  if (diff === 1) {
    return { label: "Tomorrow", tone: "soon" as const, overdue: false };
  }
  if (diff <= 6) {
    return {
      label: formatWeekday(parseDateOnly(effectiveDue)),
      tone: "soon" as const,
      overdue: false,
    };
  }
  return {
    label: formatDate(effectiveDue),
    tone: "muted" as const,
    overdue: false,
  };
}

export function pointShare(task: Task) {
  if (task.assignees.length === 0) return 0;
  return task.points / task.assignees.length;
}

export function formatPoints(value: number) {
  return Number.isInteger(value) ? String(value) : value.toFixed(1);
}

export function isCompletedThisWeek(task: Task, weekStart = startOfWeek()) {
  if (task.status !== "done" || !task.completed_at) return false;
  return new Date(task.completed_at).getTime() >= weekStart.getTime();
}

export function computeMemberStats(
  members: HouseholdMember[],
  tasks: Task[],
  weekStart = startOfWeek(),
): MemberStats[] {
  return members.map((member) => {
    const completedTasks = tasks.filter(
      (task) =>
        task.status === "done" &&
        task.completed_by === member.id &&
        isCompletedThisWeek(task, weekStart),
    );
    const allCompleted = tasks.filter(
      (task) => task.status === "done" && task.completed_by === member.id,
    );
    const openTasks = tasks.filter(
      (task) =>
        task.status !== "done" &&
        task.assignees.some((assignee) => assignee.id === member.id),
    );

    return {
      member,
      completedPoints: completedTasks.reduce((sum, task) => sum + task.points, 0),
      completedCount: completedTasks.length,
      openLoad: openTasks.reduce((sum, task) => sum + pointShare(task), 0),
      openCount: openTasks.length,
      allTimePoints: allCompleted.reduce((sum, task) => sum + task.points, 0),
    };
  });
}

export function balanceScore(stats: MemberStats[]) {
  const adultStats = stats.filter((entry) => entry.member.role !== "child");
  const active = adultStats.filter(
    (entry) => entry.completedPoints > 0 || entry.openLoad > 0,
  );
  if (active.length < 2) return 100;
  const contributions = active.map(
    (entry) => entry.completedPoints + entry.openLoad,
  );
  const max = Math.max(...contributions);
  const min = Math.min(...contributions);
  if (max <= 0) return 100;
  return clamp(Math.round(100 - ((max - min) / max) * 100), 0, 100);
}

export function buildPulse(
  tasks: Task[],
  members: HouseholdMember[],
  weekStart = startOfWeek(),
): HouseholdPulse {
  const open = tasks.filter((task) => task.status !== "done");
  const doneThisWeek = tasks.filter((task) =>
    isCompletedThisWeek(task, weekStart),
  );
  const nextDue = [...open]
    .filter((task) => Boolean(task.due_date))
    .sort((a, b) => (a.due_date ?? "").localeCompare(b.due_date ?? ""))[0];

  return {
    openTasks: open.length,
    unassignedTasks: open.filter((task) => task.assignees.length === 0).length,
    openPoints: open.reduce((sum, task) => sum + task.points, 0),
    doneThisWeek: doneThisWeek.length,
    pointsThisWeek: doneThisWeek.reduce((sum, task) => sum + task.points, 0),
    balanceScore: balanceScore(computeMemberStats(members, tasks, weekStart)),
    nextDue: nextDue ?? null,
  };
}

export function categoryBreakdown(tasks: Task[]) {
  const map = new Map<TaskCategory, { open: number; done: number; points: number }>();
  for (const task of tasks) {
    const entry = map.get(task.category) ?? { open: 0, done: 0, points: 0 };
    if (task.status === "done") entry.done += 1;
    else entry.open += 1;
    entry.points += task.points;
    map.set(task.category, entry);
  }
  return map;
}

export function completionSeries(tasks: Task[], days = 7) {
  const today = startOfToday();
  return Array.from({ length: days }, (_, index) => {
    const date = addDays(today, index - (days - 1));
    const key = toDateKey(date);
    return {
      date,
      key,
      label: formatWeekday(date),
      points: tasks
        .filter(
          (task) =>
            task.status === "done" &&
            task.completed_at &&
            toDateKey(new Date(task.completed_at)) === key,
        )
        .reduce((sum, task) => sum + task.points, 0),
    };
  });
}

export function memberById(
  members: HouseholdMember[],
  id: string | null | undefined,
) {
  if (!id) return undefined;
  return members.find((member) => member.id === id);
}

const DAYS_PER_UNIT: Record<FrequencyUnit, number> = {
  day: 1,
  week: 7,
  month: 30.4375,
  year: 365.25,
};

/** Monday-first, matching the way the week is shown around the app. */
export const WEEKDAY_OPTIONS = [
  { value: 1, short: "Mon", long: "Monday" },
  { value: 2, short: "Tue", long: "Tuesday" },
  { value: 3, short: "Wed", long: "Wednesday" },
  { value: 4, short: "Thu", long: "Thursday" },
  { value: 5, short: "Fri", long: "Friday" },
  { value: 6, short: "Sat", long: "Saturday" },
  { value: 0, short: "Sun", long: "Sunday" },
] as const;

export function weekdayLongLabel(value: number | null | undefined) {
  if (value === null || value === undefined) return null;
  return WEEKDAY_OPTIONS.find((option) => option.value === value)?.long ?? null;
}

export function ordinal(value: number) {
  const suffix =
    value % 100 >= 11 && value % 100 <= 13
      ? "th"
      : value % 10 === 1
        ? "st"
        : value % 10 === 2
          ? "nd"
          : value % 10 === 3
            ? "rd"
            : "th";
  return `${value}${suffix}`;
}

function daysInMonth(year: number, monthIndex: number) {
  return new Date(year, monthIndex + 1, 0).getDate();
}

/**
 * The next occurrence of a fixed weekday. When `inclusive` is false a job that
 * already lands today moves to next week, which is what "every Tuesday" should
 * mean once this Tuesday is being ticked off.
 */
export function nextWeekdayDate(
  from: Date,
  weekday: number,
  inclusive = false,
) {
  const base = new Date(from);
  base.setHours(12, 0, 0, 0);
  const target = ((Math.round(weekday) % 7) + 7) % 7;
  let delta = (target - base.getDay() + 7) % 7;
  if (delta === 0 && !inclusive) delta = 7;
  return toDateKey(addDays(base, delta));
}

/** The next occurrence of a day of the month, clamped to shorter months. */
export function nextMonthdayDate(
  from: Date,
  monthday: number,
  inclusive = false,
) {
  const base = new Date(from);
  base.setHours(12, 0, 0, 0);
  const day = clamp(Math.round(monthday), 1, 31);
  const thisMonth = new Date(
    base.getFullYear(),
    base.getMonth(),
    Math.min(day, daysInMonth(base.getFullYear(), base.getMonth())),
    12,
  );
  if (thisMonth.getTime() >= base.getTime()) {
    if (inclusive || toDateKey(thisMonth) !== toDateKey(base)) {
      return toDateKey(thisMonth);
    }
  }

  const nextMonthStart = new Date(base.getFullYear(), base.getMonth() + 1, 1, 12);
  const nextMonth = new Date(
    nextMonthStart.getFullYear(),
    nextMonthStart.getMonth(),
    Math.min(
      day,
      daysInMonth(nextMonthStart.getFullYear(), nextMonthStart.getMonth()),
    ),
    12,
  );
  return toDateKey(nextMonth);
}

/**
 * The next planned date for a rhythm that names a day instead of counting a
 * cycle from the last completion. Weekday wins when both are present.
 */
export function nextScheduledDate(
  from: Date,
  weekday: number | null | undefined,
  monthday: number | null | undefined,
  inclusive = false,
) {
  if (monthday !== null && monthday !== undefined) {
    return nextMonthdayDate(from, monthday, inclusive);
  }
  if (weekday !== null && weekday !== undefined) {
    return nextWeekdayDate(from, weekday, inclusive);
  }
  return null;
}

/**
 * The due date a repeating task should get next, starting from the reference
 * day. Fixed-day rhythms look forward to the named day; everything else simply
 * adds its cycle.
 */
export function nextTaskDueKey(task: Task, reference = new Date()) {
  const scheduled = nextScheduledDate(
    reference,
    task.frequency_weekday,
    task.frequency_monthday,
    false,
  );
  if (scheduled) return scheduled;
  const cycle = frequencyDays(task.frequency_interval, task.frequency_unit);
  if (!cycle) return null;
  return toDateKey(addDays(reference, Math.round(cycle)));
}

export function frequencyDays(
  interval: number | null | undefined,
  unit: FrequencyUnit | null | undefined,
) {
  if (!interval || !unit) return null;
  return interval * DAYS_PER_UNIT[unit];
}

export function frequencyFromTask(task: Task): TaskFrequency | null {
  if (!task.frequency_interval || !task.frequency_unit) return null;
  return { interval: task.frequency_interval, unit: task.frequency_unit };
}

/**
 * Universal, friendly maintenance labels for any kind of household
 * responsibility, matching the 5-tier colour progression
 * (green -> green -> yellow -> orange -> red).
 */
export function attentionLabel(score: number, openCount?: number) {
  if (openCount === 0) return "Looking Good";
  if (score >= 85) return "Time to Get It Done";
  if (score >= 65) return "A Little Behind";
  if (score >= 40) return "Worth a Look";
  if (score >= 20) return "Coming Up";
  return "Looking Good";
}

export function frequencyLabel(
  interval: number | null | undefined,
  unit: FrequencyUnit | null | undefined,
  weekday?: number | null,
  monthday?: number | null,
) {
  if (!interval || !unit) return "One-off";
  const base =
    interval === 1
      ? {
          day: "Daily",
          week: "Weekly",
          month: "Monthly",
          year: "Annually",
        }[unit]
      : `Every ${interval} ${unit}s`;

  if (weekday !== null && weekday !== undefined) {
    const day = weekdayLongLabel(weekday);
    if (day) {
      if (interval === 1 && unit === "week") return `Every ${day}`;
      if (interval === 2 && unit === "week") return `Every other ${day}`;
      return `${base} on ${day}`;
    }
  }

  if (monthday !== null && monthday !== undefined) {
    if (interval === 1 && unit === "month") {
      return `Monthly on the ${ordinal(monthday)}`;
    }
    if (interval === 1 && unit === "year") {
      return `Every year on the ${ordinal(monthday)}`;
    }
    return `${base} on the ${ordinal(monthday)}`;
  }

  return base;
}

export function taskFrequencyLabel(task: Task) {
  return frequencyLabel(
    task.frequency_interval,
    task.frequency_unit,
    task.frequency_weekday,
    task.frequency_monthday,
  );
}

export function effectiveDuration(task: Task) {
  if (task.duration_minutes && task.duration_minutes > 0) {
    return task.duration_minutes;
  }
  return clamp(Math.round(task.points * 1.5), 5, 120);
}

export function formatMinutes(minutes: number) {
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return rest === 0 ? `${hours} hr` : `${hours} hr ${rest} min`;
}

export type EffortLevel = 1 | 2 | 3;

/** Consistent time-and-effort points: light=1x, medium=2x, heavy=3x minutes. */
export function pointsForEffortMinutes(
  effort: EffortLevel,
  durationMinutes: number,
) {
  const minutes = clamp(Math.round(durationMinutes || 5), 1, 240);
  const raw = effort * minutes;
  // Round to nearest 5 for friendly numbers; keep within sensible bounds.
  return clamp(Math.round(raw / 5) * 5 || 5, 5, 120);
}

export function effortFromPointsDuration(
  points: number,
  durationMinutes: number | null | undefined,
): EffortLevel {
  const minutes = Math.max(1, durationMinutes || 10);
  const ratio = points / minutes;
  if (ratio >= 2.5) return 3;
  if (ratio >= 1.5) return 2;
  return 1;
}

/**
 * Auto-calculate an agreed/expected split from assigned responsibility points.
 * Includes adult members only (fairness is an adult concept in this app).
 */
export function assignedPointsSplit(
  members: HouseholdMember[],
  tasks: Task[],
) {
  const adults = members.filter(
    (m) => m.role === "owner" || m.role === "admin" || m.role === "adult",
  );
  const totals = new Map<string, number>();
  for (const adult of adults) totals.set(adult.id, 0);

  for (const task of tasks) {
    if (task.status === "done") continue;
    const assignees = (task.assignees ?? []).filter((a) => totals.has(a.id));
    if (assignees.length === 0) continue;
    const share = task.points / assignees.length;
    for (const assignee of assignees) {
      totals.set(assignee.id, (totals.get(assignee.id) ?? 0) + share);
    }
  }

  const totalPoints = [...totals.values()].reduce((sum, v) => sum + v, 0);
  const result = new Map<string, number>();
  if (adults.length === 0) return result;

  if (totalPoints <= 0) {
    const even = Math.floor(100 / adults.length);
    let remainder = 100 - even * adults.length;
    for (const adult of adults) {
      result.set(adult.id, even + (remainder > 0 ? 1 : 0));
      if (remainder > 0) remainder -= 1;
    }
    return result;
  }

  // Largest-remainder rounding to total exactly 100.
  const raw = adults.map((adult) => {
    const points = totals.get(adult.id) ?? 0;
    const exact = (points / totalPoints) * 100;
    const floor = Math.floor(exact);
    return { id: adult.id, floor, remainder: exact - floor };
  });
  let remaining = 100 - raw.reduce((sum, r) => sum + r.floor, 0);
  raw.sort((a, b) => b.remainder - a.remainder);
  const pct = new Map<string, number>();
  for (const r of raw) {
    pct.set(r.id, r.floor + (remaining > 0 ? 1 : 0));
    if (remaining > 0) remaining -= 1;
  }
  return pct;
}

/**
 * The agreed split to show in fairness views. A split saved by the household
 * (settings -> Agreed split) always wins; only when none has been saved do we
 * fall back to estimating shares from assigned responsibility points. Returns
 * null when neither exists.
 */
export function agreedSplitFor(
  members: HouseholdMember[],
  tasks: Task[],
): Map<string, number> | null {
  const adults = members.filter(
    (member) =>
      member.role === "owner" ||
      member.role === "admin" ||
      member.role === "adult",
  );
  if (adults.length === 0) return null;

  const saved = adults.every(
    (adult) => typeof adult.agreed_share_pct === "number",
  );
  if (saved) {
    return new Map(
      adults.map((adult) => [adult.id, adult.agreed_share_pct as number]),
    );
  }

  const hasAssignments = tasks.some(
    (task) =>
      task.status !== "done" &&
      (task.assignees ?? []).some((assignee) =>
        adults.some((adult) => adult.id === assignee.id),
      ),
  );
  if (!hasAssignments) return null;
  return assignedPointsSplit(members, tasks);
}

function relativeLastDone(value: string | null) {
  if (!value) return "Not done yet";
  const days = daysBetween(toDateKey(new Date(value)), todayKey());
  if (days <= 0) return "Last done today";
  if (days === 1) return "Last done yesterday";
  return `Last done ${days} days ago`;
}

/*
 * Seasonal months, a one-cycle snooze and a feed-sharing preference are stored
 * as small markers inside task notes. That keeps the features working on the
 * existing database without a migration, and `cleanNotes` hides the markers
 * everywhere the notes are shown to a person.
 */
const SEASON_MARKER = /\[\[season:([0-9,]*)\]\]/;
const SNOOZE_MARKER = /\[\[snooze:(\d{4}-\d{2}-\d{2})\]\]/;
const FEED_MARKER = /\[\[feed:(on|off)\]\]/;
const DUE_MARKER = /\[\[due:(\d{4}-\d{2}-\d{2})\]\]/;

export const MONTH_LABELS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
] as const;

export function cleanNotes(notes: string | null | undefined) {
  if (!notes) return null;
  const cleaned = notes
    .replace(SEASON_MARKER, "")
    .replace(SNOOZE_MARKER, "")
    .replace(FEED_MARKER, "")
    .replace(DUE_MARKER, "")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  return cleaned || null;
}

export function delayedFromDue(notes: string | null | undefined) {
  if (!notes) return null;
  const match = notes.match(DUE_MARKER);
  return match ? match[1] : null;
}

export function shareToFeed(notes: string | null | undefined) {
  if (!notes) return true;
  const match = notes.match(FEED_MARKER);
  return match ? match[1] !== "off" : true;
}

export function seasonMonths(notes: string | null | undefined) {
  if (!notes) return [] as number[];
  const match = notes.match(SEASON_MARKER);
  if (!match) return [] as number[];
  return match[1]
    .split(",")
    .map((value) => Number(value))
    .filter((value, index, all) => {
      return (
        Number.isInteger(value) &&
        value >= 1 &&
        value <= 12 &&
        all.indexOf(value) === index
      );
    })
    .sort((a, b) => a - b);
}

export function snoozedUntil(notes: string | null | undefined) {
  if (!notes) return null;
  const match = notes.match(SNOOZE_MARKER);
  return match ? match[1] : null;
}

export function isSnoozed(task: Task, reference = new Date()) {
  const until = snoozedUntil(task.notes);
  return until ? until >= toDateKey(reference) : false;
}

export function composeTaskNotes(
  notes: string | null | undefined,
  meta: {
    seasonMonths?: number[];
    snoozedUntil?: string | null;
    shareToFeed?: boolean;
    delayedFromDue?: string | null;
  },
) {
  const base = cleanNotes(notes) ?? "";
  const parts: string[] = [];
  if (meta.seasonMonths && meta.seasonMonths.length > 0) {
    parts.push(`[[season:${[...meta.seasonMonths].sort((a, b) => a - b).join(",")}]]`);
  }
  if (meta.snoozedUntil) {
    parts.push(`[[snooze:${meta.snoozedUntil}]]`);
  }
  if (meta.delayedFromDue) {
    parts.push(`[[due:${meta.delayedFromDue}]]`);
  }
  if (meta.shareToFeed === false) {
    parts.push("[[feed:off]]");
  }
  return [base, ...parts].filter(Boolean).join("\n\n").trim() || null;
}

export function seasonalLabel(months: number[]) {
  if (months.length === 0) return "Seasonal";
  if (months.length === 12) return "All year";
  return months.map((month) => MONTH_LABELS[month - 1]).join(" · ");
}

export function inSeason(task: Task, reference = new Date()) {
  const months = seasonMonths(task.notes);
  if (months.length === 0) return true;
  return months.includes(reference.getMonth() + 1);
}

function heatFromProgress(progress: number) {
  // Map progress (0 = just done, 1 = due, >1 overdue) to a 0-100 score.
  // Thresholds are proportional to the recurrence interval (the caller computes
  // progress relative to the cycle), so a daily job reaches "due" in 1 day and
  // a monthly job in ~30 days.
  if (progress <= 0) return 0;
  if (progress < 0.5) return Math.round((progress / 0.5) * 19); // Looking Good
  if (progress < 0.9) return Math.round(20 + ((progress - 0.5) / 0.4) * 19); // Coming Up
  if (progress < 1.15) return Math.round(40 + ((progress - 0.9) / 0.25) * 24); // Worth a Look
  if (progress < 1.6) return Math.round(65 + ((progress - 1.15) / 0.45) * 19); // A Little Behind
  return Math.round(85 + clamp((progress - 1.6) / 0.9, 0, 1) * 15); // Time to Get It Done
}

/**
 * Intended recurrence due date for a responsibility.
 *
 * Delaying a task moves `task.due_date` (its planned day on the calendar) but
 * must not erase its intended recurrence rhythm or overdue status.
 */
export function expectedDueDateKey(task: Task): string | null {
  // A specific day set for a task is its plan of record: the day trumps the
  // recurrence rhythm. Without one, fall back to the rhythm.
  if (task.due_date) return task.due_date;

  const cycle = frequencyDays(task.frequency_interval, task.frequency_unit);
  const hasFixedDay =
    (task.frequency_weekday !== null && task.frequency_weekday !== undefined) ||
    (task.frequency_monthday !== null && task.frequency_monthday !== undefined);

  if (task.last_completed_at && (cycle || hasFixedDay)) {
    return nextTaskDueKey(task, new Date(task.last_completed_at));
  }

  if (task.created_at && (cycle || hasFixedDay)) {
    return nextTaskDueKey(task, new Date(task.created_at));
  }

  return null;
}

/**
 * Centralized responsibility status calculation.
 *
 * Status is proportional to the recurrence interval (not fixed days). Progress
 * is measured as elapsed time / cycle length, so a daily job deteriorates much
 * faster than a monthly one. Delaying `due_date` does not reset status.
 */
export function taskHeat(task: Task, reference = new Date()): TaskHeat {
  const today = toDateKey(reference);

  if (isSnoozed(task, reference)) {
    const until = snoozedUntil(task.notes);
    return {
      score: 0,
      tone: "cool",
      label: "Snoozed",
      daysOverdue: 0,
      lastDoneLabel: until
        ? `Snoozed until ${formatDate(until, { day: "numeric", month: "short" })}`
        : "Snoozed",
    };
  }

  const cycle = frequencyDays(task.frequency_interval, task.frequency_unit);
  const expectedDue = expectedDueDateKey(task);
  const dueIn = expectedDue ? daysBetween(today, expectedDue) : null;
  const lastDoneAt = task.last_completed_at ?? task.created_at;
  const daysSinceLast = lastDoneAt
    ? Math.max(0, daysBetween(toDateKey(new Date(lastDoneAt)), today))
    : null;

  // Progress: 0 = just done, 1 = due now, >1 = overdue. Proportional to cycle.
  let progress = 0;
  if (dueIn !== null) {
    const window = cycle ?? 7;
    // 1 - dueIn/window => 0 when a full cycle remains, 1 when due today.
    progress = 1 - dueIn / window;
  } else if (cycle && daysSinceLast !== null) {
    progress = daysSinceLast / cycle;
  } else if (daysSinceLast !== null) {
    // One-off with no due date: stay calm unless it's very old.
    progress = 0;
  }

  const daysOverdue =
    dueIn !== null
      ? Math.max(0, -dueIn)
      : cycle && daysSinceLast !== null
        ? Math.max(0, daysSinceLast - cycle)
        : 0;

  let score = task.status === "done" ? 0 : clamp(heatFromProgress(progress), 0, 100);
  // A responsibility past its due day is at least "A Little Behind" (orange),
  // even when its rhythm is monthly or yearly and three days is a small piece
  // of that cycle. Daily/weekly work still escalates further by its rhythm.
  if (task.status !== "done" && daysOverdue > 0) {
    score = Math.max(score, 65);
  }
  const tone =
    score >= 85
      ? "critical"
      : score >= 65
        ? "hot"
        : score >= 40
          ? "warm"
          : score >= 20
            ? "warming"
            : "cool";

  return {
    score,
    tone,
    label: attentionLabel(score),
    daysOverdue,
    lastDoneLabel: relativeLastDone(task.last_completed_at),
  };
}

/**
 * Dynamic priority calculation — separate from maintenance status (`taskHeat`).
 *
 * Considers intended recurrence frequency (deterioration rate), completion
 * history, expected due date, days overdue, and current status. Overdue tasks
 * grow unboundedly in priority so a neglected weekly/monthly task can outrank
 * a daily task that was only recently due.
 */
export function taskPriority(task: Task, reference = new Date()): number {
  if (task.status === "done" || isSnoozed(task, reference)) return -1;

  const heat = taskHeat(task, reference);
  const cycle = frequencyDays(task.frequency_interval, task.frequency_unit) ?? 7;
  const rateWeight = 1 / Math.sqrt(Math.max(1, cycle));

  if (heat.daysOverdue > 0) {
    return 100 + heat.daysOverdue * (10 + 15 * rateWeight);
  }

  return heat.score + rateWeight;
}

export function compareTaskPriority(a: Task, b: Task, reference = new Date()) {
  const priorityDiff = taskPriority(b, reference) - taskPriority(a, reference);
  if (Math.abs(priorityDiff) > 1e-6) return priorityDiff;

  const heatDiff = taskHeat(b, reference).score - taskHeat(a, reference).score;
  if (heatDiff !== 0) return heatDiff;

  const aDue = expectedDueDateKey(a) ?? a.due_date;
  const bDue = expectedDueDateKey(b) ?? b.due_date;
  if (aDue && bDue) {
    const dueDiff = aDue.localeCompare(bDue);
    if (dueDiff !== 0) return dueDiff;
  }
  if (aDue) return -1;
  if (bDue) return 1;
  return b.points - a.points;
}

export function sortByPriority(tasks: Task[], reference = new Date()) {
  return [...tasks].sort((a, b) => compareTaskPriority(a, b, reference));
}

export function sortByHeat(tasks: Task[], reference = new Date()) {
  return sortByPriority(tasks, reference);
}

export function roomHeat(tasks: Task[], reference = new Date()) {
  const open = tasks.filter((task) => task.status !== "done");
  if (open.length === 0) {
    return {
      score: 0,
      tone: "cool" as const,
      label: attentionLabel(0, 0),
      hottest: null as Task | null,
    };
  }
  const ranked = sortByPriority(open, reference);
  const hottest = ranked[0];
  const hottestHeat = taskHeat(hottest, reference);
  const scores = open.map((task) => taskHeat(task, reference).score);
  const average = scores.reduce((sum, score) => sum + score, 0) / scores.length;
  const score = Math.round(hottestHeat.score * 0.6 + average * 0.4);
  return {
    score,
    tone: hottestHeat.tone,
    label: attentionLabel(score, open.length),
    hottest,
  };
}

export type Shortlist = {
  selected: Task[];
  waiting: Task[];
  totalMinutes: number;
  totalPoints: number;
};

/**
 * Builds a phone-sized shortlist without any AI: urgent jobs assigned to the
 * person come first, then unclaimed jobs that fit the time left, all sized by
 * duration (or points when an older task has no duration).
 */
export type TaskVisibilityView = "mine" | "all";

/** My Tasks is always the default; All Household Tasks is an explicit view. */
export const DEFAULT_TASK_VIEW: TaskVisibilityView = "mine";

/**
 * Display-only task visibility filter. My Tasks shows only responsibilities
 * assigned to the member (including shared ones); All Household Tasks shows
 * everyone's responsibilities plus unassigned ones. It never mutates tasks.
 */
export function tasksForView(
  tasks: Task[],
  view: TaskVisibilityView,
  memberId: string,
): Task[] {
  if (view === "all") return tasks;
  return tasks.filter((task) =>
    task.assignees.some((assignee) => assignee.id === memberId),
  );
}

export function buildShortlist(
  tasks: Task[],
  memberId: string | undefined,
  availableMinutes: number,
  reference = new Date(),
): Shortlist {
  const open = tasks.filter(
    (task) =>
      task.status !== "done" &&
      !isSnoozed(task, reference) &&
      inSeason(task, reference),
  );
  // My Tasks is strictly the member's own responsibilities; unassigned jobs
  // are included when viewing the whole household (memberId undefined).
  const scoped =
    memberId === undefined
      ? open
      : open.filter((task) =>
          task.assignees.some((member) => member.id === memberId),
        );
  const ranked = sortByPriority(scoped, reference);

  const selected: Task[] = [];
  const waiting: Task[] = [];
  let totalMinutes = 0;
  let totalPoints = 0;

  for (const task of ranked) {
    const minutes = effectiveDuration(task);
    if (totalMinutes + minutes <= availableMinutes) {
      selected.push(task);
      totalMinutes += minutes;
      totalPoints += task.points;
    } else {
      waiting.push(task);
    }
  }

  return { selected, waiting, totalMinutes, totalPoints };
}

export function routineReviewDue(household: Household, reference = new Date()) {
  if (!household.setup_completed_at) return false;
  const setupKey = toDateKey(new Date(household.setup_completed_at));
  const anchorKey = toDateKey(
    new Date(household.last_reviewed_at ?? household.setup_completed_at),
  );
  const today = toDateKey(reference);
  const setupDays = daysBetween(setupKey, today);
  const sinceReview = daysBetween(anchorKey, today);

  // The first month is a weekly check-in: review what is landing, add what is
  // missing, and keep the daily pace manageable. After that it settles into the
  // normal two-month rhythm.
  if (setupDays <= 35) return sinceReview >= 7;
  return sinceReview >= 60;
}

export function nextReviewDate(household: Household, reference = new Date()) {
  const anchor = household.last_reviewed_at ?? household.setup_completed_at;
  if (!anchor) return null;

  const setupStart = new Date(household.setup_completed_at ?? anchor);
  const setupKey = toDateKey(setupStart);
  const today = toDateKey(reference);
  const setupDays = daysBetween(setupKey, today);
  const setupEndKey = toDateKey(addDays(setupStart, 35));

  const weekly = addDays(new Date(anchor), 7);
  while (toDateKey(weekly) < today) {
    weekly.setDate(weekly.getDate() + 7);
  }

  if (setupDays <= 35 && toDateKey(weekly) <= setupEndKey) {
    return toDateKey(weekly);
  }

  return toDateKey(addDays(new Date(anchor), 60));
}

export function safeNextPath(value: string | null | undefined) {
  if (!value || !value.startsWith("/") || value.startsWith("//")) {
    return "/app";
  }
  return value;
}

export function greeting(timeZone?: string | null) {
  let hour = new Date().getHours();

  // Vercel sends the visitor's timezone on the request, which keeps the very
  // first server paint close to their local clock before hydration corrects it.
  if (timeZone) {
    try {
      const parts = new Intl.DateTimeFormat("en-GB", {
        timeZone,
        hour: "2-digit",
        hourCycle: "h23",
      }).formatToParts(new Date());
      const value = Number(parts.find((part) => part.type === "hour")?.value);
      if (Number.isFinite(value)) hour = value;
    } catch {
      // Fall back to the server clock for an unknown timezone.
    }
  }

  if (hour < 12) return "Good morning";
  if (hour < 18) return "Good afternoon";
  return "Good evening";
}
