"use client";

import { useMemo, useState, useTransition } from "react";
import { usePathname, useRouter } from "next/navigation";
import Link from "next/link";
import {
  ArrowUpDown,
  Check,
  ChevronDown,
  ChevronRight,
  Loader2,
  Plus,
  Search,
  SkipForward,
  Star,
  X,
} from "lucide-react";
import {
  completeTaskFormAction,
  rescheduleTaskAction,
  skipTaskAction,
} from "@/app/actions/tasks";
import { AppEmoji } from "@/components/app-emoji";
import { CompletionDateButton } from "@/components/completion-date-button";
import { CompletionPicker } from "@/components/completion-picker";
import { SharedCompletionControl } from "@/components/shared-completion-control";
import { InvitePrompt } from "@/components/invite-prompt";
import { QuickStart } from "@/components/quick-start";
import { UndoToast } from "@/components/undo-toast";
import {
  AttentionBar,
  Avatar,
  ButtonLink,
  Card,
  EmptyState,
  attentionTone,
  inputClass,
} from "@/components/ui";
import {
  DEFAULT_PLAN_MINUTES,
  PLAN_WINDOW_OPTIONS,
  normalizePlanMinutes,
} from "@/lib/plan-window";
import { completionTimestampForKey } from "@/lib/completion-date";
import {
  dateKeyInTimeZone,
  startOfWeekInTimeZone,
  todayKeyInTimeZone,
} from "@/lib/time-zone";
import { useSharedDeviceMode } from "@/lib/use-shared-device";
import { useTaskCompletion } from "@/lib/use-task-completion";
import {
  canCompleteTask,
  canEditTask,
  isAdmin,
  isAdult,
} from "@/lib/permissions";
import type { Household, HouseholdMember, Room, Task } from "@/lib/types";
import {
  agreedSplitFor,
  attentionLabel,
  blockingDependencyTasks,
  buildShortlist,
  cleanNotes,
  cn,
  effectiveDuration,
  firstName,
  fixedDayStatusLabel,
  formatDate,
  formatMinutes,
  formatPoints,
  canSkipTask,
  isCompletedThisWeek,
  isFixedDayTask,
  roomHeat,
  skippedDueDateKey,
  sortByPriority,
  sortByPriorityWithDependencies,
  taskDependencyTasks,
  taskHeat,
  toDateKey,
  todayKey,
} from "@/lib/utils";

type SortMode = "attention" | "name" | "tasks";

function RoomRow({
  href,
  emoji,
  name,
  openCount,
  score,
  tasks,
  expanded,
  onToggle,
}: {
  href: string;
  emoji: string;
  name: string;
  openCount: number;
  score: number;
  tasks: Task[];
  expanded: boolean;
  onToggle: () => void;
}) {
  const tone = attentionTone(score);
  return (
    <div className="overflow-hidden rounded-2xl border border-line bg-paper shadow-soft transition-colors hover:border-seaglass">
      <div className="flex items-center">
        <Link
          href={href}
          className="flex min-w-0 flex-1 items-center justify-between gap-4 px-4 py-3.5 text-left transition-colors hover:bg-wash/40"
        >
          <span className="flex min-w-0 flex-1 items-center gap-3">
            <span
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-wash text-xl"
              aria-hidden="true"
            >
              <AppEmoji
                emoji={emoji}
                fallback={name.trim().charAt(0).toUpperCase()}
              />
            </span>
            <span className="min-w-0">
              <span className="block truncate text-[16.5px] font-semibold leading-tight text-deep">
                {name}
              </span>
              <span className="mt-0.5 block truncate text-[11px] text-muted">
                {openCount === 0
                  ? "Nothing waiting"
                  : `${openCount} ${openCount === 1 ? "task" : "tasks"} left`}
              </span>
              <span className="sr-only">Open area</span>
            </span>
          </span>

          <span className="flex shrink-0 items-center gap-2">
            <span className="block w-28 text-right sm:w-36">
              <AttentionBar score={score} label={`${name} status`} />
              <span
                className={cn(
                  "mt-1 block text-[10.5px] font-medium leading-tight",
                  tone.text,
                )}
              >
                {attentionLabel(score, openCount)}
              </span>
            </span>
          </span>
        </Link>
        <button
          type="button"
          onClick={onToggle}
          aria-expanded={expanded}
          aria-label={
            expanded ? `Hide tasks in ${name}` : `Show tasks in ${name}`
          }
          className="mr-1 flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-muted transition-colors hover:bg-wash hover:text-deep"
        >
          <ChevronDown
            className={cn(
              "h-4 w-4 shrink-0 transition-transform",
              expanded && "rotate-180",
            )}
            aria-hidden="true"
          />
        </button>
      </div>
      {expanded && (
        <div className="border-t border-line/70 bg-wash/30 px-4 py-3">
          {tasks.length > 0 ? (
            <ul className="space-y-1.5">
              {tasks.map((task) => {
                const heat = taskHeat(task);
                return (
                  <li key={task.id}>
                    <Link
                      href={href}
                      className="flex items-center gap-2 rounded-xl border border-line/60 bg-paper px-3 py-2 text-[12px] transition-colors hover:border-seaglass"
                    >
                      <span className="min-w-0 flex-1 truncate font-medium text-deep">
                        {task.title}
                      </span>
                      <span
                        className={cn(
                          "hidden shrink-0 text-[10px] font-semibold sm:inline",
                          attentionTone(heat.score).text,
                        )}
                      >
                        {heat.label}
                      </span>
                      <span className="shrink-0 text-[10.5px] tabular-nums text-muted">
                        {formatMinutes(effectiveDuration(task))} ·{" "}
                        {task.points}p
                      </span>
                      <ChevronRight
                        className="h-3.5 w-3.5 shrink-0 text-muted"
                        aria-hidden="true"
                      />
                    </Link>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="text-[11px] text-muted">Nothing open in this area.</p>
          )}
          <Link
            href={href}
            className="mt-2 inline-flex min-h-9 items-center gap-1 text-[11px] font-semibold text-teal hover:underline"
          >
            Open {name}
            <ChevronRight className="h-3 w-3" aria-hidden="true" />
          </Link>
        </div>
      )}
    </div>
  );
}

export function RoomsHome({
  rooms,
  tasks,
  member,
  household,
  kids,
  showKids,
  householdName,
  memberCount,
  inviteCode,
  earnedPoints,
  members,
  sharedDevice = false,
  todoView = "mine",
  unassignedFilter = false,
  completionError,
  addedTaskId,
  timeZone,
}: {
  rooms: Room[];
  tasks: Task[];
  member: HouseholdMember;
  household: Household;
  kids: HouseholdMember[];
  showKids: boolean;
  householdName: string;
  memberCount: number;
  inviteCode: string;
  earnedPoints: number;
  members: HouseholdMember[];
  sharedDevice?: boolean;
  todoView?: "mine" | "all";
  unassignedFilter?: boolean;
  completionError?: string;
  addedTaskId?: string;
  timeZone?: string | null;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const returnTo = `${pathname}?view=${todoView}`;
  const [query, setQuery] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  const [sort, setSort] = useState<SortMode>("attention");
  const [message, setMessage] = useState<string | null>(
    completionError ?? null,
  );
  const admin = isAdmin(member);
  // A stored `null` means "not chosen yet"; the list always needs a concrete
  // window, so fall back to the default rather than an uncapped day.
  const windowMinutes =
    normalizePlanMinutes(household.plan_minutes) ?? DEFAULT_PLAN_MINUTES;
  const completion = useTaskCompletion(setMessage);
  const { enabled: sharedDeviceMode } = useSharedDeviceMode(sharedDevice);
  const creditMembers = useMemo(
    () => (isAdult(member) ? members : [member]),
    [member, members],
  );
  const [completingTask, setCompletingTask] = useState<{
    task: Task;
    completedAt?: string;
  } | null>(null);
  const [addingAnother, startAddAnother] = useTransition();
  const [skippingTaskId, setSkippingTaskId] = useState<string | null>(null);
  const [, startSkipTransition] = useTransition();
  // "Add another today" is an explicit opt-in: it raises the first-week cap by
  // one so the extra job appears, instead of the list quietly refilling.
  const [extraTaskIds, setExtraTaskIds] = useState<string[]>(() =>
    addedTaskId ? [addedTaskId] : [],
  );
  const [roomExpanded, setRoomExpanded] = useState<Record<string, boolean>>({});
  const [doneTodayExpanded, setDoneTodayExpanded] = useState(false);
  const showAllTasks = todoView === "all";

  const weekStart = useMemo(
    () => startOfWeekInTimeZone(new Date(), timeZone),
    [timeZone],
  );

  const myPoints = earnedPoints;

  const weekStats = useMemo(() => {
    const done = tasks.filter((task) => isCompletedThisWeek(task, weekStart));
    return {
      count: done.length,
      points: done.reduce((sum, task) => sum + task.points, 0),
    };
  }, [tasks, weekStart]);

  // Keep today's finished work visible so checking something off leaves a
  // trace for working memory and closure, even after the row leaves the list.
  const doneTodayTasks = useMemo(() => {
    const key = todayKeyInTimeZone(new Date(), timeZone);
    return tasks
      .filter(
        (task) =>
          task.status === "done" &&
          task.completed_at &&
          dateKeyInTimeZone(new Date(task.completed_at), timeZone) === key &&
          (showAllTasks || task.completed_by === member.id),
      )
      .sort((a, b) =>
        (b.completed_at ?? "").localeCompare(a.completed_at ?? ""),
      );
  }, [tasks, showAllTasks, member.id, timeZone]);
  const todayCompletedCount = doneTodayTasks.length;
  const visibleDoneTodayTasks =
    doneTodayTasks.length > 3 && !doneTodayExpanded
      ? doneTodayTasks.slice(0, 3)
      : doneTodayTasks;

  const adults = useMemo(
    () => members.filter((person) => person.role !== "child"),
    [members],
  );
  const agreedSplit = useMemo(
    () => agreedSplitFor(members, tasks),
    [members, tasks],
  );
  const weekSplit = useMemo(() => {
    const done = tasks.filter((task) => isCompletedThisWeek(task, weekStart));
    const pointsByMember = new Map<string, number>();
    for (const task of done) {
      if (!task.completed_by) continue;
      if (!adults.some((adult) => adult.id === task.completed_by)) continue;
      pointsByMember.set(
        task.completed_by,
        (pointsByMember.get(task.completed_by) ?? 0) + task.points,
      );
    }
    const total = [...pointsByMember.values()].reduce(
      (sum, points) => sum + points,
      0,
    );
    return { total, pointsByMember };
  }, [tasks, weekStart, adults]);
  const splitName = (person: HouseholdMember) =>
    person.id === member.id ? "You" : firstName(person.display_name);
  const agreedSplitText =
    agreedSplit && adults.length > 0
      ? adults
          .map(
            (adult) =>
              `${splitName(adult)} ${agreedSplit.get(adult.id) ?? 0}%`,
          )
          .join(" · ")
      : "Not set";
  const weekSplitText =
    weekSplit.total > 0
      ? adults
          .map(
            (adult) =>
              `${splitName(adult)} ${Math.round(
                ((weekSplit.pointsByMember.get(adult.id) ?? 0) /
                  weekSplit.total) *
                  100,
              )}%`,
          )
          .join(" · ")
      : "No points yet";

  const shortlist = useMemo(
    () =>
      buildShortlist(
        tasks,
        showAllTasks ? undefined : member.id,
        windowMinutes,
      ),
    [tasks, member.id, showAllTasks, windowMinutes],
  );

  // The Today card is the first to-do list people see, so completions are
  // optimistic: the row leaves the list after a short strike-through beat and
  // an Undo toast appears. Tasks only appear once they are inside their
  // rhythm-scaled visibility window (weekly one day before, fortnightly two
  // days before, etc.); priority ordering decides what appears first and the
  // time window decides how many fit.
  const focusTasks = useMemo(() => {
    const openById = new Map(
      [...shortlist.selected, ...shortlist.waiting].map((task) => [
        task.id,
        task,
      ]),
    );
    const explicitlyAdded = extraTaskIds
      .map((id) => openById.get(id))
      .filter((task): task is Task => Boolean(task));
    const combined = [...shortlist.selected];
    for (const task of explicitlyAdded) {
      if (!combined.some((item) => item.id === task.id)) combined.push(task);
    }
    const optimistic = new Set(completion.optimisticDone);
    const ordered = sortByPriorityWithDependencies(combined);
    // Never surface a dependent job before, or without, the work it waits on.
    const kept: Task[] = [];
    const keptIds = new Set<string>();
    for (const task of ordered) {
      const prerequisitesReady = blockingDependencyTasks(task, tasks).every(
        (dependency) =>
          optimistic.has(dependency.id) || keptIds.has(dependency.id),
      );
      if (!prerequisitesReady) continue;
      kept.push(task);
      keptIds.add(task.id);
    }
    return kept.filter((task) => !optimistic.has(task.id));
  }, [
    shortlist.selected,
    shortlist.waiting,
    extraTaskIds,
    tasks,
    completion.optimisticDone,
  ]);

  const showIds = useMemo(
    () => new Set(focusTasks.map((task) => task.id)),
    [focusTasks],
  );
  const waitingTasks = useMemo(() => {
    const optimistic = new Set(completion.optimisticDone);
    const ordered = sortByPriorityWithDependencies(shortlist.waiting);
    const onList = new Set(showIds);
    const visible: Task[] = [];
    for (const task of ordered) {
      if (onList.has(task.id) || optimistic.has(task.id)) continue;
      const prerequisitesOnList = blockingDependencyTasks(task, tasks).every(
        (dependency) =>
          optimistic.has(dependency.id) || onList.has(dependency.id),
      );
      if (!prerequisitesOnList) continue;
      if (taskHeat(task).score < 65) continue;
      visible.push(task);
      onList.add(task.id);
    }
    return visible;
  }, [shortlist.waiting, showIds, tasks, completion.optimisticDone]);

  const addAnotherCandidate = useMemo(() => {
    const shown = new Set(focusTasks.map((task) => task.id));
    const optimistic = new Set(completion.optimisticDone);
    const pool = sortByPriorityWithDependencies([
      ...shortlist.selected,
      ...shortlist.waiting,
    ]);
    const seen = new Set<string>();

    for (const task of pool) {
      if (seen.has(task.id)) continue;
      seen.add(task.id);
      if (optimistic.has(task.id) || shown.has(task.id)) continue;
      // Only offer the shortcut when this member is allowed to move the task.
      if (!canEditTask(member, household, task, member.user_id ?? "")) {
        continue;
      }
      // Prerequisites sort first in the pool, so if one is still unshown it
      // is offered before this task. If it cannot be shown at all, skip the
      // dependent instead of adding it alone.
      const prerequisitesReady = blockingDependencyTasks(task, tasks).every(
        (dependency) =>
          optimistic.has(dependency.id) || shown.has(dependency.id),
      );
      if (!prerequisitesReady) continue;
      return task;
    }
    return null;
  }, [
    focusTasks,
    shortlist.selected,
    shortlist.waiting,
    tasks,
    completion.optimisticDone,
    member,
    household,
  ]);

  const addAnotherToToday = () => {
    if (!addAnotherCandidate || addingAnother) return;
    const task = addAnotherCandidate;
    setMessage(null);
    startAddAnother(async () => {
      // Fixed-day commitments stay tied to their day, but already remain
      // eligible for Today's list because outstanding work is never filtered
      // out by its original due date.
      if (!isFixedDayTask(task)) {
        const result = await rescheduleTaskAction(task.id, todayKey());
        if (result?.error) {
          setMessage(result.error);
          return;
        }
      }
      setExtraTaskIds((current) =>
        current.includes(task.id) ? current : [...current, task.id],
      );
      router.refresh();
    });
  };

  const focusMinutes = focusTasks.reduce(
    (sum, task) => sum + effectiveDuration(task),
    0,
  );
  const focusPoints = focusTasks.reduce((sum, task) => sum + task.points, 0);

  const { tasksByRoom, wholeHouseTasks } = useMemo(() => {
    const byRoom = new Map<string, Task[]>();
    const wholeHouse: Task[] = [];
    for (const task of tasks) {
      if (!task.room_id) {
        wholeHouse.push(task);
        continue;
      }
      const list = byRoom.get(task.room_id);
      if (list) list.push(task);
      else byRoom.set(task.room_id, [task]);
    }
    return { tasksByRoom: byRoom, wholeHouseTasks: wholeHouse };
  }, [tasks]);

  const roomRows = useMemo(() => {
    const q = query.trim().toLowerCase();
    const mapped = rooms
      .map((room) => {
        const roomTasks = tasksByRoom.get(room.id) ?? [];
        const openTasks = sortByPriority(
          roomTasks.filter((task) => task.status !== "done"),
        );
        const heat = roomHeat(roomTasks);
        return { room, openCount: openTasks.length, heat, openTasks };
      })
      .filter(({ room }) => !q || room.name.toLowerCase().includes(q));

    return mapped.sort((a, b) => {
      if (sort === "name") return a.room.name.localeCompare(b.room.name);
      if (sort === "tasks") return b.openCount - a.openCount;
      return b.heat.score - a.heat.score;
    });
  }, [rooms, tasksByRoom, query, sort]);
  const matchingTasks = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [] as Task[];
    const matches = tasks.filter((task) =>
      [
        task.title,
        cleanNotes(task.notes) ?? "",
        task.category,
        task.room?.name ?? "",
        ...task.assignees.map((assignee) => assignee.display_name),
      ]
        .join(" ")
        .toLowerCase()
        .includes(q),
    );
    const openMatches = matches.filter((task) => task.status !== "done");
    const doneMatches = matches.filter((task) => task.status === "done");
    return [...sortByPriority(openMatches), ...doneMatches];
  }, [tasks, query]);

  const unassignedOpenTasks = useMemo(
    () =>
      sortByPriority(
        tasks.filter(
          (task) => task.status !== "done" && task.assignees.length === 0,
        ),
      ),
    [tasks],
  );
  const unassignedViewHref = `/app?view=${todoView}&filter=unassigned`;
  const allViewHref = `/app?view=${todoView}`;

  const wholeHouseOpenTasks = useMemo(
    () =>
      sortByPriority(wholeHouseTasks.filter((task) => task.status !== "done")),
    [wholeHouseTasks],
  );
  const wholeHouseOpen = wholeHouseOpenTasks.length;
  const wholeHouseHeat = roomHeat(wholeHouseTasks);

  const toggleRoom = (key: string, current: boolean) => {
    setRoomExpanded((previous) => ({ ...previous, [key]: !current }));
  };

  const hasAreas = rooms.length > 0 || wholeHouseTasks.length > 0;

  const complete = (task: Task, completedAt?: string) => {
    setMessage(null);
    if (sharedDeviceMode) {
      setCompletingTask({ task, completedAt });
      return;
    }
    // Always attribute completion to the person who actually completed it.
    completion.complete(task.id, task.title, member.id, false, completedAt);
  };

  const completeOnDate = (task: Task, dateKey: string) => {
    complete(task, completionTimestampForKey(dateKey));
  };

  const skipTask = (task: Task) => {
    if (skippingTaskId) return;
    setMessage(null);
    setSkippingTaskId(task.id);
    startSkipTransition(async () => {
      const result = await skipTaskAction(task.id);
      if (result?.error) {
        setMessage(result.error);
      } else {
        setExtraTaskIds((current) =>
          current.filter((id) => id !== task.id),
        );
      }
      setSkippingTaskId(null);
      router.refresh();
    });
  };

  return (
    <div className="space-y-5">
      {hasAreas && (
        <section className="rounded-[24px] border border-secondary/30 bg-secondary-soft p-4 shadow-soft sm:p-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-secondary">
                Today’s list
              </p>
              <p className="mt-1 font-display text-xl font-medium leading-tight tracking-[-0.02em] text-deep">
                {focusTasks.length > 0
                  ? `${focusTasks.length} ${
                      focusTasks.length === 1 ? "task" : "tasks"
                    } · ${formatMinutes(focusMinutes)}`
                  : waitingTasks.length > 0
                    ? `No task fits in ${windowMinutes} min today.`
                    : "Nothing open right now."}
              </p>
            </div>
          </div>

          <nav
            className="mt-4 inline-flex rounded-xl border border-secondary/25 bg-paper/70 p-0.5"
            aria-label="Today’s list visibility"
          >
            <Link
              href="/app?view=mine"
              aria-current={todoView === "mine" ? "true" : undefined}
              className={cn(
                "inline-flex min-h-11 items-center rounded-[10px] px-3.5 text-[12px] font-semibold transition-colors sm:min-h-9",
                todoView === "mine"
                  ? "bg-secondary text-white shadow-sm"
                  : "text-secondary-ink hover:text-deep",
              )}
            >
              My tasks
            </Link>
            <Link
              href="/app?view=all"
              aria-current={todoView === "all" ? "true" : undefined}
              className={cn(
                "inline-flex min-h-11 items-center rounded-[10px] px-3.5 text-[12px] font-semibold transition-colors sm:min-h-9",
                todoView === "all"
                  ? "bg-secondary text-white shadow-sm"
                  : "text-secondary-ink hover:text-deep",
              )}
            >
              All tasks
            </Link>
          </nav>

          <form
            action="/app/plan-window"
            method="post"
            className="mt-3 flex flex-wrap items-center gap-1.5"
          >
            <span className="mr-1 text-[11px] font-semibold uppercase tracking-[0.12em] text-secondary-ink">
              Time you have
            </span>
            {PLAN_WINDOW_OPTIONS.map((minutes) => (
              <button
                key={minutes}
                type="submit"
                name="minutes"
                value={minutes}
                className={cn(
                  "inline-flex h-11 items-center justify-center rounded-full px-3.5 text-[12px] font-semibold transition-colors sm:h-9 sm:px-3",
                  windowMinutes === minutes
                    ? "bg-secondary text-white"
                    : "border border-secondary/25 bg-paper/70 text-secondary-ink hover:bg-paper",
                )}
                aria-pressed={windowMinutes === minutes}
              >
                I have {minutes}m
              </button>
            ))}
          </form>
          <p className="mt-1.5 text-[11px] text-secondary-ink">
            The whole house plans {windowMinutes} min a day.
          </p>

          {focusTasks.length === 0 ? (
            <div className="mt-4 rounded-2xl border border-dashed border-secondary/30 bg-paper/60 px-3.5 py-4">
              <p className="text-[11.5px] leading-5 text-secondary-ink">
                {waitingTasks.length > 0
                  ? `Nothing fits in ${windowMinutes} minutes today. Add the most pressing task or choose a longer window.`
                  : todayCompletedCount > 0
                    ? "Today’s list is done. Want one more?"
                    : addAnotherCandidate
                      ? "Nothing urgent right now. Add the most pressing task anyway?"
                      : "Nothing open right now."}
              </p>
              {addAnotherCandidate && (
                <form
                  action="/app/add-another"
                  method="post"
                  className="mt-2 inline-flex"
                >
                  <input
                    type="hidden"
                    name="addedTaskId"
                    value={addAnotherCandidate.id}
                  />
                  <input
                    type="hidden"
                    name="rescheduleTaskId"
                    value={
                      isFixedDayTask(addAnotherCandidate)
                        ? ""
                        : addAnotherCandidate.id
                    }
                  />
                  <input type="hidden" name="returnTo" value={returnTo} />
                  <button
                    type="submit"
                    onClick={(event) => {
                      event.preventDefault();
                      addAnotherToToday();
                    }}
                    disabled={addingAnother}
                    className="inline-flex h-11 items-center gap-1.5 rounded-xl bg-secondary px-3.5 text-[12px] font-semibold text-white transition-colors hover:bg-secondary-ink disabled:opacity-60 sm:h-9 sm:px-3"
                  >
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                    {addingAnother ? "Adding…" : "Add another today"}
                  </button>
                </form>
              )}
            </div>
          ) : (
            <ul className="mt-4 space-y-2">
              {focusTasks.map((task) => {
                const blockingDependencies = blockingDependencyTasks(
                  task,
                  tasks,
                );
                const dependencyTasks = taskDependencyTasks(task, tasks);
                const canComplete =
                  (canCompleteTask(member, household, task) ||
                    (sharedDeviceMode && isAdult(member))) &&
                  blockingDependencies.length === 0;
                const finishing = completion.finishing.includes(task.id);
                const skipAllowed =
                  canEditTask(member, household, task, member.user_id ?? "") &&
                  canSkipTask(task);
                const skipTarget = skipAllowed
                  ? skippedDueDateKey(
                      task,
                      todayKeyInTimeZone(new Date(), timeZone),
                    )
                  : null;
                const skipLabel = skipTarget
                  ? `Skip to ${formatDate(skipTarget, {
                      weekday: "short",
                      day: "numeric",
                      month: "short",
                    })}`
                  : "Skip to next occurrence";
                const heat = taskHeat(task);
                const fixedStatus = fixedDayStatusLabel(task);
                return (
                  <li
                    key={task.id}
                    className={cn(
                      "flex items-center gap-3 rounded-2xl border border-secondary/20 bg-paper px-3 py-2.5 shadow-[0_10px_26px_-24px_rgba(48,75,80,0.55)] transition-all duration-300",
                      finishing && "opacity-60",
                    )}
                  >
                    <span
                      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-wash text-[16px]"
                      aria-hidden="true"
                    >
                      <AppEmoji
                        emoji={task.room?.emoji ?? "🏠"}
                        fallback={
                          task.room
                            ? task.room.name.trim().charAt(0).toUpperCase()
                            : "H"
                        }
                      />
                    </span>
                    <Link
                      href={
                        task.room_id
                          ? `/app/areas/${task.room_id}`
                          : "/app/areas/whole-house"
                      }
                      className="inline-flex min-h-11 min-w-0 flex-1 flex-col justify-center text-left text-[13px] text-deep transition-all duration-300 hover:underline sm:min-h-0"
                    >
                      <span
                        className={cn(
                          "truncate font-medium",
                          finishing &&
                            "line-through decoration-secondary decoration-2",
                        )}
                      >
                        {task.title}
                      </span>
                      {(showAllTasks ||
                        fixedStatus ||
                        dependencyTasks.length > 0) && (
                        <span className="mt-0.5 block truncate text-[10px] font-semibold leading-4">
                          {showAllTasks && (
                            <span className="text-muted">
                              {task.assignees.length > 0
                                ? task.assignees
                                    .map((person) =>
                                      firstName(person.display_name),
                                    )
                                    .join(", ")
                                : "Unassigned"}
                            </span>
                          )}
                          {showAllTasks &&
                            (dependencyTasks.length > 0 || fixedStatus) && (
                              <span className="text-muted"> · </span>
                            )}
                          {dependencyTasks.length > 0 && (
                            <span
                              className={
                                blockingDependencies.length > 0
                                  ? "text-clay"
                                  : "text-muted"
                              }
                            >
                              {blockingDependencies.length > 0
                                ? "Waiting for "
                                : "After "}
                              {dependencyTasks
                                .map((dependency) => dependency.title)
                                .join(", ")}
                            </span>
                          )}
                          {dependencyTasks.length > 0 && fixedStatus && (
                            <span className="text-muted"> · </span>
                          )}
                          {fixedStatus && (
                            <span
                              className={
                                isFixedDayTask(task) && heat.missedFixedDay
                                  ? "text-clay"
                                  : "text-muted"
                              }
                            >
                              {fixedStatus}
                            </span>
                          )}
                        </span>
                      )}
                    </Link>
                    <span
                      className={cn(
                        "hidden shrink-0 text-[10.5px] font-semibold sm:inline",
                        attentionTone(heat.score).text,
                      )}
                    >
                      {heat.label}
                    </span>
                    <span className="shrink-0 text-[11px] tabular-nums text-muted">
                      {formatMinutes(effectiveDuration(task))} · {task.points}p
                    </span>
                    {skipAllowed && (
                      <button
                        type="button"
                        onClick={() => skipTask(task)}
                        disabled={skippingTaskId !== null}
                        aria-label={`${skipLabel}: ${task.title}`}
                        title={skipLabel}
                        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-secondary/25 bg-paper/70 text-secondary-ink transition-colors hover:border-secondary hover:bg-paper focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary disabled:opacity-40"
                      >
                        {skippingTaskId === task.id ? (
                          <Loader2
                            className="h-3.5 w-3.5 animate-spin"
                            aria-hidden="true"
                          />
                        ) : (
                          <SkipForward
                            className="h-3.5 w-3.5"
                            aria-hidden="true"
                          />
                        )}
                      </button>
                    )}
                    <CompletionDateButton
                      taskTitle={task.title}
                      disabled={!canComplete || finishing}
                      timeZone={timeZone}
                      onSelect={(dateKey) => completeOnDate(task, dateKey)}
                      className="h-9 w-9 border border-secondary/25 bg-paper/70 text-secondary-ink hover:border-secondary hover:bg-paper"
                    />
                    {sharedDeviceMode && canComplete && !finishing ? (
                      <SharedCompletionControl
                        taskId={task.id}
                        members={creditMembers}
                        returnTo={returnTo}
                        align="right"
                        label={`Complete ${task.title}`}
                        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-secondary text-white shadow-soft transition-all hover:bg-secondary-ink"
                        onPick={() => complete(task)}
                      >
                        <Check className="h-3.5 w-3.5" strokeWidth={3} />
                      </SharedCompletionControl>
                    ) : (
                      <form action={completeTaskFormAction} className="shrink-0">
                        <input type="hidden" name="taskId" value={task.id} />
                        <input type="hidden" name="returnTo" value={returnTo} />
                        <button
                          type="submit"
                          onClick={(event) => {
                            event.preventDefault();
                            complete(task);
                          }}
                          disabled={!canComplete || finishing}
                          aria-label={
                            canComplete
                              ? `Complete ${task.title}`
                              : blockingDependencies.length > 0
                                ? `${task.title} is waiting for ${blockingDependencies
                                    .map((dependency) => dependency.title)
                                    .join(", ")}`
                                : `${task.title} cannot be completed by you`
                          }
                          className={cn(
                            "flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-secondary text-white shadow-soft transition-all hover:bg-secondary-ink disabled:opacity-40",
                            finishing && "animate-star",
                          )}
                        >
                          <Check className="h-3.5 w-3.5" strokeWidth={3} />
                        </button>
                      </form>
                    )}
                  </li>
                );
              })}
            </ul>
          )}

          {waitingTasks.length > 0 && (
            <details className="group mt-3 rounded-2xl border border-secondary/20 bg-paper/60 px-3 py-2.5">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-2 text-left [&::-webkit-details-marker]:hidden">
                <span className="min-w-0">
                  <span className="block text-[11px] font-semibold text-secondary-ink">
                    More work needing attention ({waitingTasks.length}) — beyond
                    today’s {windowMinutes} min plan
                  </span>
                  <span className="mt-0.5 block text-[10.5px] text-secondary">
                    Tap to show or hide urgent tasks that don’t fit the time
                    window
                  </span>
                </span>
                <ChevronDown
                  className="h-4 w-4 shrink-0 text-secondary transition-transform group-open:rotate-180"
                  aria-hidden="true"
                />
              </summary>
              <ul className="mt-2 space-y-1 border-t border-secondary/15 pt-2">
                  {waitingTasks.map((task) => {
                    const heat = taskHeat(task);
                    const fixedStatus = fixedDayStatusLabel(task);
                    const blockingDependencies = blockingDependencyTasks(
                      task,
                      tasks,
                    );
                    const dependencyTasks = taskDependencyTasks(task, tasks);
                    const canComplete =
                      (canCompleteTask(member, household, task) ||
                        (sharedDeviceMode && isAdult(member))) &&
                      blockingDependencies.length === 0;
                    const finishing = completion.finishing.includes(task.id);
                    const skipAllowed =
                      canEditTask(member, household, task, member.user_id ?? "") &&
                      canSkipTask(task);
                    const skipTarget = skipAllowed
                      ? skippedDueDateKey(
                          task,
                          todayKeyInTimeZone(new Date(), timeZone),
                        )
                      : null;
                    const skipLabel = skipTarget
                      ? `Skip to ${formatDate(skipTarget, {
                          weekday: "short",
                          day: "numeric",
                          month: "short",
                        })}`
                      : "Skip to next occurrence";
                    return (
                      <li
                        key={task.id}
                        className={cn(
                          "flex items-center gap-2 rounded-xl px-1 py-1.5 text-[11px] transition-opacity",
                          finishing && "opacity-60",
                        )}
                      >
                        <Link
                          href={
                            task.room_id
                              ? `/app/areas/${task.room_id}`
                              : "/app/areas/whole-house"
                          }
                          className="min-h-8 min-w-0 flex-1 truncate py-1 text-deep hover:underline"
                        >
                          {task.title}
                          {dependencyTasks.length > 0 && (
                            <span
                              className={cn(
                                "ml-1.5 text-[10px] font-semibold",
                                blockingDependencies.length > 0
                                  ? "text-clay"
                                  : "text-muted",
                              )}
                            >
                              {blockingDependencies.length > 0
                                ? "Waiting for "
                                : "After "}
                              {dependencyTasks
                                .map((dependency) => dependency.title)
                                .join(", ")}
                            </span>
                          )}
                          {fixedStatus && (
                            <span
                              className={cn(
                                "ml-1.5 text-[10px] font-semibold",
                                heat.missedFixedDay
                                  ? "text-clay"
                                  : "text-muted",
                              )}
                            >
                              {fixedStatus}
                            </span>
                          )}
                        </Link>
                        <span
                          className={cn(
                            "hidden shrink-0 text-[10.5px] font-semibold sm:inline",
                            attentionTone(heat.score).text,
                          )}
                        >
                          {heat.label}
                        </span>
                        <span className="shrink-0 text-[10.5px] tabular-nums text-muted">
                          {formatMinutes(effectiveDuration(task))} ·{" "}
                          {task.points}p
                        </span>
                        {skipAllowed && (
                          <button
                            type="button"
                            onClick={() => skipTask(task)}
                            disabled={skippingTaskId !== null}
                            aria-label={`${skipLabel}: ${task.title}`}
                            title={skipLabel}
                            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-secondary/25 bg-paper/70 text-secondary-ink transition-colors hover:border-secondary hover:bg-paper focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary disabled:opacity-40"
                          >
                            {skippingTaskId === task.id ? (
                              <Loader2
                                className="h-3 w-3 animate-spin"
                                aria-hidden="true"
                              />
                            ) : (
                              <SkipForward
                                className="h-3 w-3"
                                aria-hidden="true"
                              />
                            )}
                          </button>
                        )}
                        <CompletionDateButton
                          taskTitle={task.title}
                          disabled={!canComplete || finishing}
                          timeZone={timeZone}
                          onSelect={(dateKey) =>
                            completeOnDate(task, dateKey)
                          }
                          className="h-8 w-8 border border-secondary/25 bg-paper/70 text-secondary-ink hover:border-secondary hover:bg-paper"
                        />
                        {sharedDeviceMode && canComplete && !finishing ? (
                          <SharedCompletionControl
                            taskId={task.id}
                            members={creditMembers}
                            returnTo={returnTo}
                            align="right"
                            label={`Complete ${task.title}`}
                            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-secondary text-white shadow-soft transition-all hover:bg-secondary-ink"
                            onPick={() => complete(task)}
                          >
                            <Check
                              className="h-3 w-3"
                              strokeWidth={3}
                              aria-hidden="true"
                            />
                          </SharedCompletionControl>
                        ) : (
                          <form action={completeTaskFormAction} className="shrink-0">
                            <input type="hidden" name="taskId" value={task.id} />
                            <input type="hidden" name="returnTo" value={returnTo} />
                            <button
                              type="submit"
                              onClick={(event) => {
                                event.preventDefault();
                                complete(task);
                              }}
                              disabled={!canComplete || finishing}
                              aria-label={
                                canComplete
                                  ? `Complete ${task.title}`
                                  : blockingDependencies.length > 0
                                    ? `${task.title} is waiting for ${blockingDependencies
                                        .map((dependency) => dependency.title)
                                        .join(", ")}`
                                    : `${task.title} cannot be completed by you`
                              }
                              className={cn(
                                "flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-secondary text-white shadow-soft transition-all hover:bg-secondary-ink disabled:opacity-40",
                                finishing && "animate-star",
                              )}
                            >
                              <Check
                                className="h-3 w-3"
                                strokeWidth={3}
                                aria-hidden="true"
                              />
                            </button>
                          </form>
                        )}
                      </li>
                    );
                  })}
              </ul>
            </details>
          )}

          <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
            <p className="text-[11px] text-secondary-ink">
              {formatPoints(focusPoints)} pts on today’s list
              {waitingTasks.length > 0
                ? ` · ${waitingTasks.length} more open not fitting ${windowMinutes} min`
                : ""}
            </p>
            <div className="flex flex-wrap items-center gap-2">
              {focusTasks.length > 0 && addAnotherCandidate && (
                <form action="/app/add-another" method="post">
                  <input
                    type="hidden"
                    name="addedTaskId"
                    value={addAnotherCandidate.id}
                  />
                  <input
                    type="hidden"
                    name="rescheduleTaskId"
                    value={
                      isFixedDayTask(addAnotherCandidate)
                        ? ""
                        : addAnotherCandidate.id
                    }
                  />
                  <input type="hidden" name="returnTo" value={returnTo} />
                  <button
                    type="submit"
                    onClick={(event) => {
                      event.preventDefault();
                      addAnotherToToday();
                    }}
                    disabled={addingAnother}
                    className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-secondary/30 bg-paper px-3 text-[11.5px] font-semibold text-secondary-ink transition-colors hover:bg-paper/80 disabled:opacity-60 sm:min-h-8"
                  >
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                    {addingAnother ? "Adding…" : "Add another today"}
                  </button>
                </form>
              )}
            </div>
          </div>

          {doneTodayTasks.length > 0 ? (
            <div className="mt-4 border-t border-secondary/20 pt-3">
              <div className="flex items-center justify-between gap-2">
                <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-secondary-ink">
                  Done today ({doneTodayTasks.length})
                </p>
                {doneTodayTasks.length > 3 && (
                  <button
                    type="button"
                    onClick={() => setDoneTodayExpanded((current) => !current)}
                    aria-expanded={doneTodayExpanded}
                    aria-controls="done-today-list"
                    className="inline-flex min-h-9 items-center gap-1 rounded-lg px-2 text-[10.5px] font-semibold text-secondary-ink transition-colors hover:bg-paper/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary"
                  >
                    {doneTodayExpanded
                      ? "Show fewer"
                      : `Show all (${doneTodayTasks.length})`}
                    <ChevronDown
                      className={cn(
                        "h-3 w-3 transition-transform",
                        doneTodayExpanded && "rotate-180",
                      )}
                      aria-hidden="true"
                    />
                  </button>
                )}
              </div>
              <ul
                id="done-today-list"
                className="mt-2 space-y-1"
                aria-label="Tasks finished today"
              >
                {visibleDoneTodayTasks.map((task) => {
                  const finishedBy = task.completed_by
                    ? members.find((person) => person.id === task.completed_by)
                    : null;
                  return (
                    <li
                      key={task.id}
                      className="flex items-center gap-2 rounded-xl bg-paper/70 px-2.5 py-1.5 text-[11.5px]"
                    >
                      <span
                        className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#e7f0ef] text-[#3f6668]"
                        aria-hidden="true"
                      >
                        <Check className="h-3 w-3" strokeWidth={3} />
                      </span>
                      <span className="min-w-0 flex-1 truncate font-medium text-deep">
                        {task.title}
                      </span>
                      <span className="shrink-0 text-[10.5px] text-muted">
                        {task.room ? task.room.name : "Whole house"}
                        {showAllTasks &&
                        finishedBy &&
                        finishedBy.id !== member.id
                          ? ` · ${finishedBy.display_name}`
                          : ""}
                      </span>
                    </li>
                  );
                })}
              </ul>
            </div>
          ) : (
            <p className="mt-1.5 text-[11px] text-secondary-ink">
              Nothing finished yet today
            </p>
          )}

          {message && (
            <p className="mt-2 rounded-xl bg-[#f7eae5] px-3 py-2 text-[12px] text-[#98543f]" role="alert">
              {message}
            </p>
          )}
        </section>
      )}

      {hasAreas && (
        <div className="grid gap-2 rounded-2xl border border-line bg-paper p-3 shadow-soft sm:grid-cols-[1fr_1fr_1.4fr] sm:items-center sm:gap-3">
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-mist text-teal">
              <Star className="h-3.5 w-3.5" />
            </span>
            <div>
              <p className="text-[10.5px] font-semibold uppercase tracking-[0.14em] text-muted">
                This week
              </p>
              <p className="text-[12px] font-semibold text-deep">
                {formatPoints(weekStats.points)} pts · {weekStats.count}{" "}
                {weekStats.count === 1 ? "task" : "tasks"}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2.5 sm:border-l sm:border-line sm:pl-3">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#f6f0e3] text-[#7c6744]">
              <Star className="h-3.5 w-3.5 fill-[#d3a35d] text-[#d3a35d]" />
            </span>
            <div>
              <p className="text-[10.5px] font-semibold uppercase tracking-[0.14em] text-muted">
                Earned by you
              </p>
              <p className="text-[12px] font-semibold text-deep">
                {myPoints} pts
              </p>
            </div>
          </div>
          <div className="min-w-0 sm:border-l sm:border-line sm:pl-3">
            <p className="text-[10.5px] font-semibold uppercase tracking-[0.14em] text-muted">
              Split
            </p>
            <p className="mt-0.5 text-[11.5px] font-semibold leading-4 text-deep">
              Agreed: {agreedSplitText}
            </p>
            <p className="mt-0.5 text-[10.5px] leading-4 text-muted">
              This week: {weekSplitText}
            </p>
          </div>
        </div>
      )}

      {memberCount <= 1 && (
        <InvitePrompt inviteCode={inviteCode} householdName={householdName} />
      )}

      {hasAreas && (
      <div className="flex items-center justify-between gap-2">
        {!unassignedFilter &&
          (searchOpen ? (
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
              <input
                type="search"
                value={query}
                autoFocus
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search areas or tasks…"
                className={cn(inputClass, "pl-10 pr-12")}
                aria-label="Search areas and tasks"
              />
              <button
                type="button"
                onClick={() => {
                  setQuery("");
                  setSearchOpen(false);
                }}
                className="absolute right-0.5 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-xl text-muted hover:bg-mist hover:text-deep"
                aria-label="Close search"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              className="flex h-11 w-11 items-center justify-center rounded-full bg-teal text-white shadow-soft transition-colors hover:bg-[#557d7f]"
              aria-label="Search areas and tasks"
            >
              <Search className="h-4 w-4" />
            </button>
          ))}

        <div
          className={cn(
            "flex flex-wrap items-center justify-end gap-2",
            unassignedFilter && "w-full",
          )}
        >
          <Link
            href={unassignedFilter ? allViewHref : unassignedViewHref}
            aria-current={unassignedFilter ? "true" : undefined}
            className={cn(
              "inline-flex min-h-11 items-center gap-1.5 rounded-xl border px-3 text-[12px] font-semibold transition-colors sm:min-h-9",
              unassignedFilter
                ? "border-deep bg-deep text-white"
                : "border-line bg-paper text-deep hover:border-seaglass",
            )}
          >
            Unassigned
            <span
              className={cn(
                "rounded-full px-1.5 py-0.5 text-[10px] tabular-nums",
                unassignedFilter
                  ? "bg-paper/20 text-white"
                  : "bg-wash text-muted",
              )}
            >
              {unassignedOpenTasks.length}
            </span>
          </Link>
          {!unassignedFilter && (
            <label className="inline-flex h-11 items-center gap-1.5 rounded-xl border border-line bg-paper px-3 text-[12px] font-medium text-deep sm:h-9">
              <ArrowUpDown className="h-3.5 w-3.5 text-muted" aria-hidden="true" />
              <select
                value={sort}
                onChange={(event) => setSort(event.target.value as SortMode)}
                className="bg-transparent text-[12px] font-medium text-deep focus:outline-none"
                aria-label="Sort areas"
              >
                <option value="attention">Most urgent</option>
                <option value="name">A – Z</option>
                <option value="tasks">Most tasks</option>
              </select>
            </label>
          )}
          {admin && (
            <ButtonLink
              href="/app/setup"
              size="sm"
              className="hidden sm:inline-flex"
            >
              <Plus className="h-3.5 w-3.5" />
              Add area
            </ButtonLink>
          )}
        </div>
      </div>
      )}

      {unassignedFilter ? (
        <div className="space-y-4 pb-16 sm:pb-0">
          <section className="rounded-2xl border border-line bg-paper p-4 shadow-soft">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted">
                  Unassigned tasks
                </p>
                <p className="mt-1 font-display text-xl font-medium tracking-[-0.02em] text-deep">
                  {unassignedOpenTasks.length === 0
                    ? "Everything open has an owner."
                    : `${unassignedOpenTasks.length} ${
                        unassignedOpenTasks.length === 1 ? "task" : "tasks"
                      } waiting for someone`}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {admin && (
                  <ButtonLink href="/app/setup?deal=1" size="sm">
                    <Plus className="h-3.5 w-3.5" />
                    Deal the cards
                  </ButtonLink>
                )}
                <Link
                  href={allViewHref}
                  className="inline-flex min-h-11 items-center rounded-xl px-3 text-[11.5px] font-semibold text-muted hover:bg-wash hover:text-deep sm:min-h-9"
                >
                  Show all areas
                </Link>
              </div>
            </div>
            {unassignedOpenTasks.length === 0 ? (
              <p className="mt-3 rounded-xl bg-wash px-3 py-2.5 text-[11.5px] leading-5 text-muted">
                Every open task is assigned.
                {admin
                  ? " You can still open the card game to reshuffle who owns what."
                  : ""}
              </p>
            ) : (
              <ul className="mt-3 space-y-2">
                {unassignedOpenTasks.map((task) => {
                  const heat = taskHeat(task);
                  return (
                    <li key={task.id}>
                      <Link
                        href={
                          task.room_id
                            ? `/app/areas/${task.room_id}`
                            : "/app/areas/whole-house"
                        }
                        className="group flex items-center gap-3 rounded-xl border border-line bg-wash/40 px-3 py-2.5 transition-colors hover:border-seaglass hover:bg-paper"
                      >
                        <span
                          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-paper text-[16px]"
                          aria-hidden="true"
                        >
                          <AppEmoji
                            emoji={task.room?.emoji ?? "🏠"}
                            fallback={
                              task.room
                                ? task.room.name.trim().charAt(0).toUpperCase()
                                : "H"
                            }
                          />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-[13px] font-semibold text-deep">
                            {task.title}
                          </span>
                          <span className="mt-0.5 block truncate text-[10.5px] text-muted">
                            {task.room?.name ?? "Whole house"} ·{" "}
                            {formatMinutes(effectiveDuration(task))} ·{" "}
                            {task.points}p · Unassigned
                          </span>
                        </span>
                        <span
                          className={cn(
                            "shrink-0 text-[10.5px] font-semibold",
                            attentionTone(heat.score).text,
                          )}
                        >
                          {heat.label}
                        </span>
                        <ChevronRight
                          className="h-4 w-4 shrink-0 text-muted transition-transform group-hover:translate-x-0.5 group-hover:text-deep"
                          aria-hidden="true"
                        />
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </div>
      ) : query.trim() ? (
        <div className="space-y-4 pb-16 sm:pb-0">
          {matchingTasks.length > 0 && (
            <section className="space-y-2">
              <div className="flex items-baseline justify-between gap-2 px-1">
                <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted">
                  Matching tasks
                </p>
                <p className="text-[10.5px] text-muted">
                  {matchingTasks.length} found
                </p>
              </div>
              <div className="space-y-2">
                {matchingTasks.map((task) => {
                  const done = task.status === "done";
                  const heat = taskHeat(task);
                  return (
                    <Link
                      key={task.id}
                      href={
                        task.room_id
                          ? `/app/areas/${task.room_id}`
                          : "/app/areas/whole-house"
                      }
                      className="group flex items-center gap-3 rounded-2xl border border-line bg-paper px-3.5 py-3 shadow-soft transition-all hover:border-seaglass"
                    >
                      <span
                        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-wash text-[16px]"
                        aria-hidden="true"
                      >
                        <AppEmoji
                          emoji={task.room?.emoji ?? "🏠"}
                          fallback={
                            task.room
                              ? task.room.name.trim().charAt(0).toUpperCase()
                              : "H"
                          }
                        />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span
                          className={cn(
                            "block truncate text-[13px] font-semibold text-deep",
                            done && "text-muted line-through",
                          )}
                        >
                          {task.title}
                        </span>
                        <span className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[10.5px] text-muted">
                          <span>{task.room?.name ?? "Whole house"}</span>
                          {task.assignees.length > 0 && (
                            <>
                              <span className="h-0.5 w-0.5 rounded-full bg-seaglass" />
                              <span className="truncate">
                                {task.assignees
                                  .map((person) => person.display_name)
                                  .join(", ")}
                              </span>
                            </>
                          )}
                          <span className="h-0.5 w-0.5 rounded-full bg-seaglass" />
                          <span>
                            {formatMinutes(effectiveDuration(task))} ·{" "}
                            {task.points}p
                          </span>
                        </span>
                      </span>
                      <span
                        className={cn(
                          "shrink-0 text-[10.5px] font-semibold",
                          done
                            ? "text-muted"
                            : attentionTone(heat.score).text,
                        )}
                      >
                        {done ? "Done" : heat.label}
                      </span>
                      <ChevronRight
                        className="h-4 w-4 shrink-0 text-muted transition-transform group-hover:translate-x-0.5 group-hover:text-deep"
                        aria-hidden="true"
                      />
                    </Link>
                  );
                })}
              </div>
            </section>
          )}

          {roomRows.length > 0 && (
            <div className="space-y-2.5">
              {roomRows.map(({ room, openCount, heat, openTasks }) => {
                const expanded = roomExpanded[room.id] ?? false;
                return (
                  <RoomRow
                    key={room.id}
                    href={`/app/areas/${room.id}`}
                    emoji={room.emoji}
                    name={room.name}
                    openCount={openCount}
                    score={heat.score}
                    tasks={openTasks}
                    expanded={expanded}
                    onToggle={() => toggleRoom(room.id, expanded)}
                  />
                );
              })}
            </div>
          )}

          {matchingTasks.length === 0 && roomRows.length === 0 && (
            <Card className="p-6">
              <EmptyState
                title="No matching areas or tasks"
                description="Try another area or task name, or clear your search to see everything again."
              />
            </Card>
          )}
        </div>
      ) : roomRows.length === 0 && wholeHouseTasks.length === 0 ? (
        admin ? (
          <QuickStart householdName={householdName} />
        ) : (
          <Card className="p-6">
            <EmptyState
              title="No areas set up yet"
              description="An admin needs to add the household’s areas and tasks. Once they do, everything will appear here."
            />
          </Card>
        )
      ) : (
        <div className="space-y-2.5 pb-16 sm:pb-0">
          {roomRows.map(({ room, openCount, heat, openTasks }) => {
            const expanded = roomExpanded[room.id] ?? false;
            return (
              <RoomRow
                key={room.id}
                href={`/app/areas/${room.id}`}
                emoji={room.emoji}
                name={room.name}
                openCount={openCount}
                score={heat.score}
                tasks={openTasks}
                expanded={expanded}
                onToggle={() => toggleRoom(room.id, expanded)}
              />
            );
          })}

          {wholeHouseTasks.length > 0 && (
            <RoomRow
              href="/app/areas/whole-house"
              emoji="🏠"
              name="Whole house"
              openCount={wholeHouseOpen}
              score={wholeHouseHeat.score}
              tasks={wholeHouseOpenTasks}
              expanded={roomExpanded["whole-house"] ?? false}
              onToggle={() =>
                toggleRoom("whole-house", roomExpanded["whole-house"] ?? false)
              }
            />
          )}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
        {hasAreas && (
          <ButtonLink href="/app/areas" variant="ghost" size="sm">
            {admin ? "Manage & edit areas" : "View areas"}
          </ButtonLink>
        )}

        {showKids && kids.length > 0 && (
          <Link
            href="/app/kids"
            className="inline-flex min-h-11 items-center gap-2 rounded-2xl border border-[#eadfc8] bg-[#f6f0e3] px-3 text-[12px] font-semibold text-[#7c6744] transition-colors hover:border-[#d3a35d] sm:min-h-9"
          >
            <div className="flex -space-x-1.5">
              {kids.slice(0, 3).map((kid) => (
                <Avatar key={kid.id} member={kid} size="xs" />
              ))}
            </div>
            Kids’ corner
          </Link>
        )}
      </div>

      {admin && hasAreas && (
        <Link
          href="/app/setup"
          className="fixed bottom-[calc(6rem+env(safe-area-inset-bottom))] right-5 z-20 flex h-14 w-14 items-center justify-center rounded-full bg-teal text-white shadow-[0_18px_40px_-14px_rgba(48,75,80,0.65)] transition-transform active:scale-95 sm:hidden"
          aria-label="Add an area"
        >
          <Plus className="h-6 w-6" />
        </Link>
      )}

      <CompletionPicker
        open={Boolean(completingTask)}
        taskTitle={completingTask?.task.title ?? ""}
        dateLabel={
          completingTask?.completedAt
            ? formatDate(toDateKey(new Date(completingTask.completedAt)), {
                weekday: "short",
                day: "numeric",
                month: "short",
              })
            : null
        }
        members={creditMembers}
        onClose={() => setCompletingTask(null)}
        onSelect={(selected) => {
          const pending = completingTask;
          setCompletingTask(null);
          if (!pending) return;
          completion.complete(
            pending.task.id,
            pending.task.title,
            selected.id,
            true,
            pending.completedAt,
          );
        }}
      />

      {completion.undo && (
        <UndoToast
          title={completion.undo.title}
          completedOn={completion.undo.completedOn}
          pending={completion.pending}
          onUndo={completion.undoLast}
          onDismiss={completion.dismissUndo}
        />
      )}
    </div>
  );
}
