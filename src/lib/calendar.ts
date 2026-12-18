import type { Task } from "@/lib/types";
import {
  addDays,
  compareTaskPriority,
  daysBetween,
  effectiveDuration,
  expectedDueDateKey,
  inSeason,
  isFixedDayTask,
  isSnoozed,
  orderTasksWithDependencies,
  sortByPriority,
  toDateKey,
} from "@/lib/utils";

export type PlannedTask = {
  task: Task;
  minutes: number;
  /** The day comes from the task's rhythm rather than an explicit due date. */
  projected: boolean;
  /** Balancing moved the job off its due day to keep the day under the cap. */
  moved: boolean;
};

export type CalendarDay = {
  key: string;
  date: Date;
  weekday: string;
  dayNumber: string;
  month: string;
  isToday: boolean;
  isPast: boolean;
  planned: PlannedTask[];
  completed: Task[];
  minutes: number;
  points: number;
};

export type CalendarPlan = {
  days: CalendarDay[];
  totalMinutes: number;
  totalPoints: number;
  plannedCount: number;
  unscheduled: Task[];
};

const weekdayFormat = new Intl.DateTimeFormat("en-GB", { weekday: "short" });
const dayFormat = new Intl.DateTimeFormat("en-GB", { day: "numeric" });
const monthFormat = new Intl.DateTimeFormat("en-GB", { month: "short" });

/**
 * The day a job is due. The calendar uses the same due-date source of truth
 * as the area screen and urgency calculation, so status and placement agree.
 */
export function taskAnchorKey(task: Task): string | null {
  return expectedDueDateKey(task);
}

/**
 * Lays the open jobs across a Sunday-to-Saturday week. Overdue jobs roll onto
 * the start of the week, and anything that would push a day past the minute cap
 * is moved to the nearest lighter day. Pure and on-device.
 */
export function buildWeekPlan(
  tasks: Task[],
  weekStart: Date,
  dailyCap: number,
  reference = new Date(),
  memberId?: string,
): CalendarPlan {
  const weekStartKey = toDateKey(weekStart);
  const todayKey = toDateKey(reference);

  const days: CalendarDay[] = Array.from({ length: 7 }, (_, index) => {
    const date = addDays(weekStart, index);
    const key = toDateKey(date);
    return {
      key,
      date,
      weekday: weekdayFormat.format(date),
      dayNumber: dayFormat.format(date),
      month: monthFormat.format(date),
      isToday: key === todayKey,
      isPast: key < todayKey,
      planned: [],
      completed: [],
      minutes: 0,
      points: 0,
    };
  });
  const byKey = new Map(days.map((day) => [day.key, day]));

  // My Tasks (a memberId is supplied) is strictly responsibilities assigned to
  // that member; All Household Tasks leaves memberId undefined so everyone's
  // work, including unassigned jobs, is laid out together.
  const scoped =
    memberId === undefined
      ? tasks
      : tasks.filter((task) =>
          task.assignees.some((assignee) => assignee.id === memberId),
        );

  for (const task of scoped) {
    if (task.status !== "done" || !task.completed_at) continue;
    const key = toDateKey(new Date(task.completed_at));
    byKey.get(key)?.completed.push(task);
  }

  const open = scoped.filter(
    (task) =>
      task.status !== "done" &&
      !isSnoozed(task, reference) &&
      inSeason(task, reference),
  );
  const ranked = sortByPriority(open, reference);
  const unscheduled: Task[] = [];
  const todayIndex = days.findIndex((day) => day.isToday);
  const dailyProjected: { task: Task; minutes: number; fromIndex: number }[] = [];

  for (const task of ranked) {
    const anchorKey = taskAnchorKey(task);
    if (!anchorKey) {
      unscheduled.push(task);
      continue;
    }

    let anchorIndex: number;
    if (anchorKey < todayKey) {
      // Still owed: carry it to today, or to Monday when looking further ahead.
      const carryKey = weekStartKey > todayKey ? weekStartKey : todayKey;
      anchorIndex = daysBetween(weekStartKey, carryKey);
    } else {
      anchorIndex = daysBetween(weekStartKey, anchorKey);
    }

    if (anchorIndex < 0 || anchorIndex > 6) continue;

    const minutes = effectiveDuration(task);
    // Anything due today (including a task just moved to today) stays on
    // today's list even when the day is already over its time budget. Fixed-day
    // commitments also stay on their designated day instead of being balanced
    // onto a different day. Future flexible work still balances under the cap.
    const pinnedToToday =
      (todayIndex >= 0 && anchorIndex === todayIndex) || isFixedDayTask(task);
    let target = anchorIndex;
    if (!pinnedToToday) {
      target = -1;
      for (let index = anchorIndex; index < days.length; index += 1) {
        if (days[index].minutes + minutes <= dailyCap) {
          target = index;
          break;
        }
      }

      if (target === -1) {
        // A day is already full and no later day fits: use the lightest day.
        target = anchorIndex;
        for (let index = anchorIndex + 1; index < days.length; index += 1) {
          if (days[index].minutes < days[target].minutes) target = index;
        }
      }
    }

    const day = days[target];
    day.planned.push({
      task,
      minutes,
      projected: !task.due_date,
      moved: target !== anchorIndex,
    });
    day.minutes += minutes;
    day.points += task.points;

    if (task.frequency_interval === 1 && task.frequency_unit === "day") {
      dailyProjected.push({ task, minutes, fromIndex: target + 1 });
    }
  }

  for (const { task, minutes, fromIndex } of dailyProjected) {
    const start = Math.max(fromIndex, todayIndex >= 0 ? todayIndex : 0);
    for (let index = start; index < days.length; index += 1) {
      const day = days[index];
      if (day.planned.some((entry) => entry.task.id === task.id)) continue;
      day.planned.push({
        task,
        minutes,
        projected: true,
        moved: false,
      });
      day.minutes += minutes;
      day.points += task.points;
    }
  }

  for (const day of days) {
    const entriesById = new Map(day.planned.map((entry) => [entry.task.id, entry]));
    const ordered = orderTasksWithDependencies(
      day.planned
        .map((entry) => entry.task)
        .sort((a, b) => compareTaskPriority(a, b, reference)),
    );
    day.planned = ordered
      .map((task) => entriesById.get(task.id))
      .filter((entry): entry is PlannedTask => Boolean(entry));
    day.completed.sort((a, b) =>
      (b.completed_at ?? "").localeCompare(a.completed_at ?? ""),
    );
  }

  return {
    days,
    totalMinutes: days.reduce((sum, day) => sum + day.minutes, 0),
    totalPoints: days.reduce((sum, day) => sum + day.points, 0),
    plannedCount: days.reduce((sum, day) => sum + day.planned.length, 0),
    unscheduled,
  };
}
