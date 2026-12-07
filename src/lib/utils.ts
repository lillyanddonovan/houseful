import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";
import type {
  HouseholdMember,
  HouseholdPulse,
  MemberStats,
  Task,
  TaskCategory,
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
  if (!task.due_date) {
    return { label: "No date", tone: "muted" as const, overdue: false };
  }

  const diff = daysBetween(toDateKey(reference), task.due_date);
  if (diff < 0) {
    const days = Math.abs(diff);
    return {
      label: days === 1 ? "Yesterday" : `${days} days late`,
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
      label: formatWeekday(parseDateOnly(task.due_date)),
      tone: "soon" as const,
      overdue: false,
    };
  }
  return {
    label: formatDate(task.due_date),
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

export function safeNextPath(value: string | null | undefined) {
  if (!value || !value.startsWith("/") || value.startsWith("//")) {
    return "/app";
  }
  return value;
}

export function greeting() {
  const hour = new Date().getHours();
  if (hour < 12) return "Good morning";
  if (hour < 18) return "Good afternoon";
  return "Good evening";
}
