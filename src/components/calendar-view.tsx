"use client";

import {
  useEffect,
  useMemo,
  useRef,
  useState,
  useTransition,
  type PointerEvent as ReactPointerEvent,
} from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  GripVertical,
  Loader2,
  Undo2,
} from "lucide-react";
import {
  rescheduleTaskAction,
} from "@/app/actions/tasks";
import { ButtonLink, ProgressBar, attentionTone } from "@/components/ui";
import { UndoToast } from "@/components/undo-toast";
import { buildWeekPlan, type PlannedTask } from "@/lib/calendar";
import {
  DEFAULT_PLAN_MINUTES,
  normalizePlanMinutes,
} from "@/lib/plan-window";

import { useTaskCompletion } from "@/lib/use-task-completion";
import { canCompleteTask } from "@/lib/permissions";
import type { Household, HouseholdMember, Task } from "@/lib/types";
import {
  addDays,
  blockingDependencyTasks,
  buildShortlist,
  cn,
  daysBetween,
  effectiveDuration,
  firstName,
  fixedDayCommitmentLabel,
  fixedDayStatusLabel,
  formatDateTime,
  formatMinutes,
  isFixedDayTask,
  startOfToday,
  startOfWeek,
  taskDependencyTasks,
  taskHeat,
  toDateKey,
  DEFAULT_TASK_VIEW,
  type TaskVisibilityView,
} from "@/lib/utils";

const LONG_PRESS_MS = 420;

const dayLabelFormat = new Intl.DateTimeFormat("en-GB", {
  weekday: "long",
  day: "numeric",
  month: "long",
});

function weekLabel(start: Date, end: Date) {
  const sameMonth = start.getMonth() === end.getMonth();
  const startFormat = new Intl.DateTimeFormat(
    "en-GB",
    sameMonth ? { day: "numeric" } : { day: "numeric", month: "short" },
  );
  const endFormat = new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
  });
  return `${startFormat.format(start)} – ${endFormat.format(end)}`;
}

function relativeDayLabel(offset: number) {
  if (offset === 0) return "Today";
  if (offset === 1) return "Tomorrow";
  if (offset === -1) return "Yesterday";
  return `${Math.abs(offset)} days ${offset > 0 ? "ahead" : "back"}`;
}

function relativeWeekLabel(offset: number) {
  if (offset === 0) return "This week";
  if (offset === 1) return "Next week";
  if (offset === -1) return "Last week";
  return `${Math.abs(offset)} weeks ${offset > 0 ? "ahead" : "back"}`;
}

function budgetWidth(minutes: number, cap: number) {
  if (cap <= 0) return 0;
  return Math.min(100, (minutes / cap) * 100);
}

type TaskView = TaskVisibilityView;

export function CalendarView({
  tasks,
  member,
  household,
  planMinutes,
  initialView,
  initialMode,
}: {
  tasks: Task[];
  member: HouseholdMember;
  household: Household;
  planMinutes: number | null;
  initialView?: TaskView;
  initialMode?: "day" | "week";
}) {
  const router = useRouter();
  const [mode, setMode] = useState<"day" | "week">(initialMode ?? "day");
  // My Tasks is the default every time the to-do list opens. Only an explicit
  // link (?view=all) starts on All Household Tasks.
  const [view, setView] = useState<TaskView>(() =>
    initialView === "all" ? "all" : DEFAULT_TASK_VIEW,
  );
  const [dayOffset, setDayOffset] = useState(0);
  const [weekOffset, setWeekOffset] = useState(0);
  // The budget lives on the household, so every device plans the same day.
  const windowMinutes = normalizePlanMinutes(planMinutes) ?? DEFAULT_PLAN_MINUTES;
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [moving, setMoving] = useState<{
    task: Task;
    fromKey: string;
  } | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [lastMove, setLastMove] = useState<{
    taskId: string;
    previousDue: string | null;
    title: string;
  } | null>(null);
  const [pending, startTransition] = useTransition();
  const [optimisticDue, setOptimisticDue] = useState<Record<string, string | null>>({});
  const completion = useTaskCompletion(setMessage);

  // Completed tasks leave the plan immediately, and moved tasks jump right away;
  // the server catches up behind them.
  const visibleTasks = useMemo(
    () =>
      tasks
        .filter((task) => !completion.optimisticDone.includes(task.id))
        .map((task) =>
          task.id in optimisticDue
            ? { ...task, due_date: optimisticDue[task.id] }
            : task,
        ),
    [tasks, completion.optimisticDone, optimisticDue],
  );

  const pressTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pressOrigin = useRef<{ x: number; y: number } | null>(null);
  const suppressClick = useRef(false);

  useEffect(() => {
    return () => {
      if (pressTimer.current) clearTimeout(pressTimer.current);
    };
  }, []);

  const isDay = mode === "day";
  const today = useMemo(() => startOfToday(), []);
  const selectedDate = useMemo(
    () => addDays(today, dayOffset),
    [today, dayOffset],
  );
  const selectedKey = toDateKey(selectedDate);
  const weekStart = useMemo(
    () =>
      isDay
        ? startOfWeek(selectedDate)
        : addDays(startOfWeek(), weekOffset * 7),
    [isDay, selectedDate, weekOffset],
  );
  const activeMemberId = view === "mine" ? member.id : undefined;
  const plan = useMemo(
    () =>
      buildWeekPlan(
        visibleTasks,
        weekStart,
        windowMinutes,
        today,
        activeMemberId,
      ),
    [visibleTasks, weekStart, windowMinutes, today, activeMemberId],
  );
  const weekEnd = addDays(weekStart, 6);
  const selectedDay = plan.days.find((day) => day.key === selectedKey) ?? null;
  const todayKeyString = useMemo(() => toDateKey(today), [today]);
  const tomorrowKeyString = useMemo(
    () => toDateKey(addDays(today, 1)),
    [today],
  );
  const moveDayOptions = useMemo(() => {
    const options = plan.days.map((day) => ({
      key: day.key,
      label: day.isToday ? "Today" : `${day.weekday} ${day.dayNumber}`,
    }));
    if (!options.some((option) => option.key === todayKeyString)) {
      options.unshift({ key: todayKeyString, label: "Today" });
    }
    return options;
  }, [plan.days, todayKeyString]);

  const fitsToday = useMemo(
    () => buildShortlist(visibleTasks, activeMemberId, windowMinutes, today),
    [visibleTasks, activeMemberId, windowMinutes, today],
  );

  const shift = (delta: number) => {
    if (isDay) setDayOffset((value) => value + delta);
    else setWeekOffset((value) => value + delta);
  };

  const goToday = () => {
    setMode("day");
    setDayOffset(0);
  };

  const complete = (task: Task) => {
    setMessage(null);
    // Attribute completion to the actual completer; original assignee stays on task.
    completion.complete(task.id, task.title, member.id);
  };

  const clearPress = () => {
    if (pressTimer.current) {
      clearTimeout(pressTimer.current);
      pressTimer.current = null;
    }
    pressOrigin.current = null;
  };

  const startPress =
    (task: Task, dayKey: string) => (event: ReactPointerEvent) => {
      // Fixed-day commitments stay on their required day and cannot be dragged.
      if (isFixedDayTask(task)) return;
      if (event.pointerType === "mouse" && event.button !== 0) return;
      suppressClick.current = false;
      clearPress();
      pressOrigin.current = { x: event.clientX, y: event.clientY };
      pressTimer.current = setTimeout(() => {
        suppressClick.current = true;
        setExpandedId(null);
        setMessage(null);
        setMoving({ task, fromKey: dayKey });
        if (typeof navigator !== "undefined" && navigator.vibrate) {
          navigator.vibrate(10);
        }
      }, LONG_PRESS_MS);
    };

  const trackPress = (event: ReactPointerEvent) => {
    const origin = pressOrigin.current;
    if (!origin) return;
    if (
      Math.abs(event.clientX - origin.x) > 10 ||
      Math.abs(event.clientY - origin.y) > 10
    ) {
      clearPress();
    }
  };

  const reschedule = (task: Task, dateKey: string) => {
    setExpandedId(null);
    setMessage(null);
    const previousDue = task.due_date ?? null;
    setOptimisticDue((current) => ({ ...current, [task.id]: dateKey }));
    setLastMove({
      taskId: task.id,
      previousDue,
      title: task.title,
    });
    startTransition(async () => {
      const result = await rescheduleTaskAction(task.id, dateKey);
      if (result?.error) {
        setOptimisticDue((current) => {
          const next = { ...current };
          delete next[task.id];
          return next;
        });
        setLastMove(null);
        setMessage(result.error);
        return;
      }
      router.refresh();
    });
  };

  const moveTo = (dateKey: string) => {
    if (!moving) return;
    if (isFixedDayTask(moving.task)) {
      setMoving(null);
      return;
    }
    if (dateKey === moving.fromKey) {
      setMoving(null);
      return;
    }
    const task = moving.task;
    setMoving(null);
    reschedule(task, dateKey);
  };

  const undoMove = () => {
    if (!lastMove) return;
    const move = lastMove;
    setLastMove(null);
    setMessage(null);
    setOptimisticDue((current) => ({
      ...current,
      [move.taskId]: move.previousDue,
    }));
    startTransition(async () => {
      const result = await rescheduleTaskAction(
        move.taskId,
        move.previousDue,
      );
      if (result?.error) {
        setOptimisticDue((current) => {
          const next = { ...current };
          delete next[move.taskId];
          return next;
        });
        setMessage(result.error);
        return;
      }
      router.refresh();
    });
  };

  const details = (entry: PlannedTask, fromKey: string) => {
    const { task, minutes, moved } = entry;
    const heat = taskHeat(task, today);
    const tone = attentionTone(heat.score);
    const assigneeLabel =
      task.assignees.length > 0
        ? `Assigned to ${task.assignees
            .map((person) => firstName(person.display_name))
            .join(", ")}`
        : "Unassigned";
    const blockingDependencies = blockingDependencyTasks(task, tasks);
    const dependencyTasks = taskDependencyTasks(task, tasks);
    const canComplete =
      canCompleteTask(member, household, task) &&
      blockingDependencies.length === 0;
    const finishing = completion.finishing.includes(task.id);
    const fixedCommitment = fixedDayCommitmentLabel(task);
    const fixedStatus = fixedDayStatusLabel(task);
    const fixedTask = isFixedDayTask(task);
    return (
      <div className="mt-1 rounded-lg border border-line bg-paper px-2 py-1.5 text-[10.5px] leading-4 text-muted">
        <p className="flex flex-wrap items-center gap-x-1.5 text-deep">
          <span className="font-semibold">{formatMinutes(minutes)}</span>
          <span className="text-seaglass">·</span>
          <span>{task.points} pts</span>
          <span className="text-seaglass">·</span>
          <span className={cn("font-semibold", tone.text)}>{heat.label}</span>
          <span className="text-seaglass">·</span>
          <span className="truncate">{assigneeLabel}</span>
        </p>
        <p className="truncate">
          {task.room?.name ?? "Whole house"}
          {task.last_completed_at
            ? ` · last done ${formatDateTime(task.last_completed_at)}`
            : " · not done yet"}
        </p>
        {fixedCommitment && (
          <p
            className={cn(
              "truncate font-semibold",
              heat.missedFixedDay ? "text-clay" : "text-deep",
            )}
          >
            {fixedStatus ?? fixedCommitment}
          </p>
        )}
        {dependencyTasks.length > 0 && (
          <p
            className={cn(
              "truncate font-semibold",
              blockingDependencies.length > 0 ? "text-clay" : "text-muted",
            )}
          >
            {blockingDependencies.length > 0 ? "Waiting for " : "After "}
            {dependencyTasks.map((dependency) => dependency.title).join(", ")}
          </p>
        )}
        {moved && (
          <p className="text-teal">
            Balanced onto this day to keep the week even.
          </p>
        )}
        <div className="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-1">
          <Link
            href={
              task.room_id
                ? `/app/areas/${task.room_id}`
                : "/app/areas/whole-house"
            }
            className="font-semibold text-teal hover:underline"
          >
            Open
          </Link>
          <button
            type="button"
            onClick={() => complete(task)}
            disabled={!canComplete || finishing}
            className="font-semibold text-teal hover:underline disabled:opacity-50"
          >
            Mark done
          </button>
          {!fixedTask && fromKey !== todayKeyString && (
            <button
              type="button"
              onClick={() => reschedule(task, todayKeyString)}
              disabled={pending}
              className="font-semibold text-teal hover:underline disabled:opacity-50"
            >
              Move to today
            </button>
          )}
          {!fixedTask && fromKey !== tomorrowKeyString && (
            <button
              type="button"
              onClick={() => reschedule(task, tomorrowKeyString)}
              disabled={pending}
              className="font-semibold text-teal hover:underline disabled:opacity-50"
            >
              Move to tomorrow
            </button>
          )}
          {!fixedTask && (
            <button
              type="button"
              onClick={() => {
                if (moving?.task.id === task.id) {
                  setMoving(null);
                  return;
                }
                setMessage(null);
                setMoving({ task, fromKey });
              }}
              disabled={pending}
              className="font-semibold text-teal hover:underline disabled:opacity-50"
            >
              {moving?.task.id === task.id ? "Cancel move" : "Pick another day…"}
            </button>
          )}
          <span
            className={cn(
              "ml-auto h-1.5 w-6 rounded-full",
              attentionTone(taskHeat(task, today).score).bar,
            )}
            aria-hidden="true"
          />
        </div>
        {moving?.task.id === task.id && (
          <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
            <span className="text-[10.5px] font-semibold text-deep">
              Move to:
            </span>
            {moveDayOptions.map((option) => (
              <button
                key={option.key}
                type="button"
                onClick={() => moveTo(option.key)}
                disabled={pending}
                className={cn(
                  "min-h-8 rounded-lg border px-2.5 text-[10.5px] font-semibold transition-colors disabled:opacity-50",
                  option.key === fromKey
                    ? "border-line bg-wash text-muted hover:bg-paper"
                    : "border-teal/40 bg-paper text-teal hover:bg-mist",
                )}
              >
                {option.key === fromKey ? "Keep it here" : option.label}
              </button>
            ))}
            <button
              type="button"
              onClick={() => setMoving(null)}
              className="min-h-8 rounded-lg px-2 text-[10.5px] font-semibold text-muted hover:bg-wash hover:text-deep"
            >
              Cancel
            </button>
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <div
            className="inline-flex rounded-xl border border-line bg-paper p-0.5"
            role="tablist"
            aria-label="Calendar view"
          >
            <button
              type="button"
              role="tab"
              aria-selected={isDay}
              onClick={goToday}
              className={cn(
                "min-h-11 rounded-[10px] px-3.5 text-[12px] font-semibold transition-colors sm:min-h-9",
                isDay
                  ? "bg-strong text-white shadow-sm"
                  : "text-muted hover:text-deep",
              )}
            >
              Today
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={!isDay}
              onClick={() => setMode("week")}
              className={cn(
                "min-h-11 rounded-[10px] px-3.5 text-[12px] font-semibold transition-colors sm:min-h-9",
                !isDay
                  ? "bg-strong text-white shadow-sm"
                  : "text-muted hover:text-deep",
              )}
            >
              Week
            </button>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => shift(-1)}
              className="flex h-11 w-11 items-center justify-center rounded-xl border border-line bg-paper text-deep transition-colors hover:border-seaglass"
              aria-label={isDay ? "Previous day" : "Previous week"}
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <div className="min-w-[9.5rem] text-center">
              <p className="text-[13px] font-semibold text-deep">
                {isDay
                  ? dayLabelFormat.format(selectedDate)
                  : weekLabel(weekStart, weekEnd)}
              </p>
              <p className="text-[10px] text-muted">
                {isDay
                  ? relativeDayLabel(dayOffset)
                  : relativeWeekLabel(weekOffset)}
              </p>
            </div>
            <button
              type="button"
              onClick={() => shift(1)}
              className="flex h-11 w-11 items-center justify-center rounded-xl border border-line bg-paper text-deep transition-colors hover:border-seaglass"
              aria-label={isDay ? "Next day" : "Next week"}
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div
            className="inline-flex rounded-xl border border-line bg-paper p-0.5"
            role="tablist"
            aria-label="Task visibility"
          >
            <button
              type="button"
              role="tab"
              aria-selected={view === "mine"}
              onClick={() => setView("mine")}
              className={cn(
                "min-h-11 rounded-[10px] px-3.5 text-[12px] font-semibold transition-colors sm:min-h-9",
                view === "mine" ? "bg-deep text-white shadow-sm" : "text-muted hover:text-deep",
              )}
            >
              My Tasks
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={view === "all"}
              onClick={() => setView("all")}
              className={cn(
                "min-h-11 rounded-[10px] px-3.5 text-[12px] font-semibold transition-colors sm:min-h-9",
                view === "all" ? "bg-deep text-white shadow-sm" : "text-muted hover:text-deep",
              )}
            >
              All Household Tasks
            </button>
          </div>
          <Link
            href="/app"
            className="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-line bg-paper px-3 text-[11.5px] font-medium text-muted transition-colors hover:border-seaglass hover:text-deep sm:min-h-9"
            title="Your daily time budget is set on the Areas page"
          >
            <Clock className="h-3.5 w-3.5 text-teal" />
            Planning {windowMinutes} min a day
            <span className="text-seaglass">·</span>
            <span className="font-semibold text-teal">Change in Areas</span>
          </Link>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[10.5px] text-muted">
        <span className="inline-flex items-center gap-1.5 font-semibold text-deep">
          {pending ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin text-teal" />
          ) : (
            <Clock className="h-3.5 w-3.5 text-teal" />
          )}
          {isDay && selectedDay
            ? `${selectedDay.planned.length} ${
                selectedDay.planned.length === 1 ? "job" : "jobs"
              }`
            : `${plan.plannedCount} ${
                plan.plannedCount === 1 ? "job" : "jobs"
              }`}
        </span>
        <span>
          {formatMinutes(
            isDay && selectedDay ? selectedDay.minutes : plan.totalMinutes,
          )}{" "}
          of work
        </span>
        <span>
          {isDay && selectedDay ? selectedDay.points : plan.totalPoints} pts
        </span>
        <span className="text-seaglass">·</span>
        <span>
          {isDay
            ? "Tap a job for details, or move it to today or tomorrow"
            : "Tap a job for details, or move it to today, tomorrow, or another day"}
        </span>
      </div>

      {moving && (
        <div className="rounded-2xl border border-teal/40 bg-mist px-3.5 py-2.5 text-[11.5px] text-deep">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex min-w-0 items-center gap-2">
              <GripVertical className="h-4 w-4 shrink-0 text-teal" />
              <span className="truncate">
                Moving{" "}
                <strong className="font-semibold">{moving.task.title}</strong> —
                choose a day.
              </span>
            </span>
            <button
              type="button"
              onClick={() => setMoving(null)}
              className="rounded-lg px-2 py-1 text-[10.5px] font-semibold text-muted hover:bg-paper hover:text-deep"
            >
              Cancel
            </button>
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-1.5">
            {moveDayOptions.map((option) => (
              <button
                key={option.key}
                type="button"
                onClick={() => moveTo(option.key)}
                disabled={pending}
                className={cn(
                  "min-h-9 rounded-lg border px-2.5 text-[11px] font-semibold transition-colors disabled:opacity-50",
                  option.key === moving.fromKey
                    ? "border-line bg-paper text-muted hover:bg-wash"
                    : "border-teal/40 bg-paper text-teal hover:bg-white",
                )}
              >
                {option.key === moving.fromKey ? "Keep it here" : option.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {message && (
        <p className="rounded-xl border border-[#e6c9c0] bg-[#f7eae5] px-3 py-2 text-[11px] text-[#98543f]">
          {message}
        </p>
      )}

      {lastMove && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#d8e4e3] bg-[#eef4f3] px-3.5 py-2.5 text-[11.5px] text-deep">
          <span className="min-w-0 truncate">
            Moved <strong className="font-semibold">{lastMove.title}</strong>.
          </span>
          <button
            type="button"
            onClick={undoMove}
            disabled={pending}
            className="inline-flex items-center gap-1.5 rounded-lg bg-paper px-2.5 py-1 text-[10.5px] font-semibold text-teal transition-colors hover:bg-white disabled:opacity-50"
          >
            <Undo2 className="h-3 w-3" />
            Undo move
          </button>
        </div>
      )}

      {isDay ? (
        !selectedDay ? (
          <p className="rounded-2xl border border-dashed border-seaglass bg-wash/60 px-4 py-8 text-center text-[12px] text-muted">
            This day is outside the current plan window.
          </p>
        ) : (
          <div className="rounded-2xl border border-line bg-paper p-4 shadow-soft sm:p-5">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-muted">
                  {dayOffset === 0 ? "Today’s list" : "The day’s list"}
                </p>
                <p className="font-display text-xl font-medium leading-tight text-deep">
                  {selectedDay.weekday} {selectedDay.dayNumber}{" "}
                  {selectedDay.month}
                </p>
              </div>
              <div className="text-right">
                <p
                  className={cn(
                    "text-[11px] font-semibold tabular-nums",
                    selectedDay.minutes > windowMinutes
                      ? "text-[#98543f]"
                      : "text-deep",
                  )}
                >
                  {selectedDay.minutes}/{windowMinutes} min
                </p>
                <p className="text-[10.5px] text-muted">
                  {selectedDay.planned.length}{" "}
                  {selectedDay.planned.length === 1 ? "job" : "jobs"} ·{" "}
                  {selectedDay.points} pts
                </p>
              </div>
            </div>

            <ProgressBar
              value={budgetWidth(selectedDay.minutes, windowMinutes)}
              className="mt-2 h-1.5"
              label="Minutes planned for the selected day"
              barClassName={
                selectedDay.minutes > 0
                  ? attentionTone(
                      budgetWidth(selectedDay.minutes, windowMinutes),
                    ).bar
                  : undefined
              }
            />

            <div className="mt-3 space-y-2">
              {selectedDay.planned.length === 0 && (
                <p className="rounded-xl border border-dashed border-line px-3 py-6 text-center text-[11px] text-muted">
                  Nothing planned for this day. Use the week view to move a job
                  onto it.
                </p>
              )}

              {selectedDay.planned.map((entry) => {
                const { task, minutes } = entry;
                const entryKey = `${selectedDay.key}:${task.id}`;
                const expanded = expandedId === entryKey;
                const finishing = completion.finishing.includes(task.id);
                const heat = taskHeat(task, today);
                const tone = attentionTone(heat.score);
                const mine = task.assignees.some(
                  (person) => person.id === member.id,
                );
                return (
                  <div key={entryKey}>
                    <div
                      className={cn(
                        "flex items-center gap-2 rounded-xl border px-2.5 py-2.5 transition-all duration-300",
                        finishing && "opacity-60",
                        expanded
                          ? "border-teal bg-mist"
                          : "border-line bg-wash/50 hover:border-seaglass",
                        mine && !expanded && "border-teal/30",
                      )}
                    >
                      {(() => {
                        const canComplete =
                          canCompleteTask(member, household, task) &&
                          blockingDependencyTasks(task, tasks).length === 0;
                        return (
                          <button
                            type="button"
                            onClick={() => complete(task)}
                            disabled={!canComplete || finishing}
                            className={cn(
                              "tap-target flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-teal text-white transition-all disabled:opacity-40",
                              finishing && "animate-star",
                            )}
                            aria-label={
                              canComplete
                                ? `Complete ${task.title}`
                                : `${task.title} cannot be completed by you`
                            }
                          >
                            <Check className="h-3 w-3" strokeWidth={3} />
                          </button>
                        );
                      })()}
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedId(expanded ? null : entryKey)
                        }
                        className="min-w-0 flex-1 text-left"
                        aria-expanded={expanded}
                      >
                        <span className="flex items-center gap-1.5">
                          <span
                            className={cn("h-2 w-2 shrink-0 rounded-full", tone.bar)}
                            title={heat.label}
                            aria-hidden="true"
                          />
                          <span className="text-[12px]" aria-hidden="true">
                            {task.room?.emoji ?? "🏠"}
                          </span>
                          <span
                            className={cn(
                              "min-w-0 flex-1 truncate text-[12px] font-medium text-deep transition-all duration-300",
                              finishing &&
                                "line-through decoration-secondary decoration-2",
                            )}
                          >
                            {task.title}
                            {view === "all" && task.assignees.length > 0 && (
                              <span className="ml-1 text-[10.5px] font-normal text-muted">
                                · Assigned to{" "}
                                {task.assignees
                                  .map((p) => firstName(p.display_name))
                                  .join(", ")}
                              </span>
                            )}
                            {view === "all" && task.assignees.length === 0 && (
                              <span className="ml-1 text-[10.5px] font-normal text-muted">
                                · Unassigned
                              </span>
                            )}
                          </span>
                        </span>
                      </button>
                      <span className={cn("hidden shrink-0 text-[10.5px] font-medium sm:inline", tone.text)}>
                        {heat.label}
                      </span>
                      <span className="shrink-0 text-[10.5px] tabular-nums text-muted">
                        {formatMinutes(minutes)}
                      </span>
                    </div>
                    {expanded && details(entry, selectedDay.key)}
                  </div>
                );
              })}

              {selectedDay.completed.length > 0 && (
                <p
                  className="flex items-center gap-1.5 pt-1 text-[10px] text-[#3f6668]"
                  title={selectedDay.completed
                    .map((task) => task.title)
                    .join(", ")}
                >
                  <Check className="h-3 w-3" strokeWidth={3} />
                  {selectedDay.completed.length} done
                </p>
              )}
            </div>
          </div>
        )
      ) : (
        <>
          <div className="rounded-2xl border border-line bg-paper p-3 shadow-soft">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="inline-flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-muted">
                <Clock className="h-3.5 w-3.5 text-teal" />
                Fits in your {windowMinutes} min today
              </p>
              <span className="text-[10px] font-medium text-deep">
                {fitsToday.selected.length}{" "}
                {fitsToday.selected.length === 1 ? "job" : "jobs"} ·{" "}
                {formatMinutes(fitsToday.totalMinutes)}
                {fitsToday.waiting.length > 0
                  ? ` · ${fitsToday.waiting.length} waiting`
                  : ""}
              </span>
            </div>
            {fitsToday.selected.length === 0 ? (
              <p className="mt-1.5 text-[10.5px] text-muted">
                Every open job takes longer than this window. Try a bigger one on
                the Areas page, or enjoy the break.
              </p>
            ) : (
              <ul className="mt-2 flex flex-wrap gap-1.5">
                {fitsToday.selected.map((task) => {
                  const finishing = completion.finishing.includes(task.id);
                  return (
                    <li
                      key={task.id}
                      className={cn(
                        "inline-flex max-w-full items-center gap-1.5 rounded-full border border-line bg-wash/70 py-1 pl-2 pr-1 text-[10.5px] text-deep transition-all duration-300",
                        finishing && "opacity-60",
                      )}
                    >
                      <span aria-hidden="true">{task.room?.emoji ?? "🏠"}</span>
                      <button
                        type="button"
                        onClick={() => setExpandedId(task.id)}
                        className={cn(
                          "max-w-[11rem] truncate font-medium hover:underline",
                          finishing &&
                            "line-through decoration-secondary decoration-2",
                        )}
                      >
                        {task.title}
                      </button>
                      {view === "all" && (
                        <span className="shrink-0 text-[10.5px] text-muted">
                          {task.assignees.length > 0
                            ? `Assigned to ${task.assignees
                                .map((p) => firstName(p.display_name))
                                .join(", ")}`
                            : "Unassigned"}
                        </span>
                      )}
                      <span className="shrink-0 text-[10.5px] text-muted">
                        {formatMinutes(effectiveDuration(task))}
                      </span>
                      {(() => {
                        const canComplete =
                          canCompleteTask(member, household, task) &&
                          blockingDependencyTasks(task, tasks).length === 0;
                        return (
                          <button
                            type="button"
                            onClick={() => complete(task)}
                            disabled={!canComplete || finishing}
                            className={cn(
                              "tap-target flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-teal text-white transition-all disabled:opacity-40",
                              finishing && "animate-star",
                            )}
                            aria-label={
                              canComplete
                                ? `Complete ${task.title}`
                                : `${task.title} cannot be completed by you`
                            }
                          >
                            <Check className="h-2.5 w-2.5" strokeWidth={3} />
                          </button>
                        );
                      })()}
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          <div className="-mx-1 flex snap-x gap-2 overflow-x-auto px-1 pb-2 md:mx-0 md:grid md:grid-cols-7 md:gap-2.5 md:overflow-visible md:px-0 md:pb-0">
            {plan.days.map((day) => {
              const ratio =
                windowMinutes > 0 ? day.minutes / windowMinutes : 0;
              const tone = attentionTone(Math.min(100, ratio * 100));
              const over = day.minutes > windowMinutes;
              return (
                <div
                  key={day.key}
                  className={cn(
                    "relative flex w-[172px] shrink-0 snap-start flex-col rounded-2xl border bg-paper p-2.5 md:w-auto",
                    day.isToday ? "border-teal shadow-soft" : "border-line",
                    day.isPast && "bg-wash/40",
                  )}
                >
                  <button
                    type="button"
                    onClick={() => {
                      setMode("day");
                      setDayOffset(daysBetween(toDateKey(today), day.key));
                    }}
                    className="text-left"
                    title={`Open ${day.weekday} ${day.dayNumber} in day view`}
                  >
                    <div className="flex items-baseline justify-between gap-1">
                      <p
                        className={cn(
                          "text-[10.5px] font-semibold uppercase tracking-[0.14em]",
                          day.isToday ? "text-teal" : "text-muted",
                        )}
                      >
                        {day.weekday}
                        {day.isToday && " · Today"}
                      </p>
                      <p
                        className={cn(
                          "text-[10.5px] font-medium tabular-nums",
                          over ? "text-[#98543f]" : "text-muted",
                        )}
                        title={`${day.minutes} of ${windowMinutes} minutes planned`}
                      >
                        {day.minutes > 0 ? `${day.minutes}/${windowMinutes}m` : "—"}
                      </p>
                    </div>
                    <p className="font-display text-lg font-medium leading-tight text-deep">
                      {day.dayNumber}
                    </p>
                  </button>
                  <ProgressBar
                    value={Math.min(100, ratio * 100)}
                    className="mt-1 h-1"
                    label={`Minutes planned on day ${day.dayNumber}`}
                    barClassName={day.minutes > 0 ? tone.bar : undefined}
                  />

                  <div className="mt-2 flex-1 space-y-1">
                    {day.planned.length === 0 && day.completed.length === 0 && (
                      <p className="rounded-lg border border-dashed border-line px-2 py-2 text-center text-[10.5px] text-muted">
                        Free
                      </p>
                    )}

                    {day.planned.map((entry) => {
                      const { task, minutes } = entry;
                      const entryKey = `${day.key}:${task.id}`;
                      const expanded = expandedId === entryKey;
                      const heat = taskHeat(task, today);
                      const tone = attentionTone(heat.score);
                      const mine = task.assignees.some(
                        (person) => person.id === member.id,
                      );
                      return (
                        <div key={entryKey}>
                          <button
                            type="button"
                            onPointerDown={startPress(task, day.key)}
                            onPointerMove={trackPress}
                            onPointerUp={clearPress}
                            onPointerLeave={clearPress}
                            onPointerCancel={clearPress}
                            onContextMenu={(event) => event.preventDefault()}
                            onClick={() => {
                              if (suppressClick.current) {
                                suppressClick.current = false;
                                return;
                              }
                              setExpandedId(expanded ? null : entryKey);
                            }}
                            className={cn(
                              "flex w-full select-none items-center gap-1.5 rounded-lg border px-1.5 py-1 text-left transition-colors",
                              expanded
                                ? "border-teal bg-mist"
                                : "border-transparent bg-wash/70 hover:border-seaglass hover:bg-wash",
                              mine && !expanded && "border-teal/30",
                            )}
                            style={{ WebkitTouchCallout: "none" }}
                            title={`${task.title} (${heat.label}) — ${formatMinutes(minutes)}. Tap for details, hold to move.`}
                            aria-expanded={expanded}
                          >
                            <span
                              className={cn("h-1.5 w-1.5 shrink-0 rounded-full", tone.bar)}
                              aria-hidden="true"
                            />
                            <span
                              className="text-[11px] leading-none"
                              aria-hidden="true"
                            >
                              {task.room?.emoji ?? "🏠"}
                            </span>
                            <span className="min-w-0 flex-1 truncate text-[10.5px] font-medium text-deep">
                              {task.title}
                              {view === "all" && task.assignees.length > 0 && (
                                <span className="ml-1 text-[10.5px] font-normal text-muted">
                                  · Assigned to{" "}
                                  {task.assignees
                                    .map((p) => firstName(p.display_name))
                                    .join(", ")}
                                </span>
                              )}
                              {view === "all" && task.assignees.length === 0 && (
                                <span className="ml-1 text-[10.5px] font-normal text-muted">
                                  · Unassigned
                                </span>
                              )}
                            </span>
                            <span className="shrink-0 text-[10.5px] tabular-nums text-muted">
                              {formatMinutes(minutes)}
                            </span>
                          </button>

                          {expanded && details(entry, day.key)}
                        </div>
                      );
                    })}

                    {day.completed.length > 0 && (
                      <p
                        className="flex items-center gap-1 px-0.5 text-[10.5px] text-[#3f6668]"
                        title={day.completed
                          .map((task) => task.title)
                          .join(", ")}
                      >
                        <Check
                          className="h-2.5 w-2.5 shrink-0"
                          strokeWidth={3}
                        />
                        {day.completed.length} done
                      </p>
                    )}
                  </div>

                  {moving && (
                    <button
                      type="button"
                      onClick={() => moveTo(day.key)}
                      className={cn(
                        "absolute inset-0 z-10 flex items-center justify-center rounded-2xl border-2 border-dashed bg-paper/85 px-2 text-center text-[10.5px] font-semibold backdrop-blur-[1px] transition-colors",
                        day.key === moving.fromKey
                          ? "border-seaglass text-muted hover:bg-wash"
                          : "border-teal/60 text-teal hover:bg-mist",
                      )}
                    >
                      {day.key === moving.fromKey ? "Keep it here" : "Move here"}
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </>
      )}

      <div className="flex flex-col gap-2 text-[10.5px] leading-4 text-muted sm:flex-row sm:items-center sm:justify-between">
        <p>
          {isDay
            ? "The day’s list is your to-do list. Tap a job for details, move it to today or tomorrow, or switch to Week to see the whole rhythm."
            : "Tap a job for details, or move it to today, tomorrow, or another day. Today uses the same time budget."}
        </p>
        <ButtonLink href="/app/areas" variant="ghost" size="sm">
          See every area
        </ButtonLink>
      </div>

      {!isDay && plan.unscheduled.length > 0 && (
        <p className="text-[10px] text-[#8a6138]">
          {plan.unscheduled.length} open{" "}
          {plan.unscheduled.length === 1 ? "job has" : "jobs have"} no rhythm or
          due date yet.
        </p>
      )}

      {completion.undo && (
        <UndoToast
          title={completion.undo.title}
          pending={completion.pending}
          onUndo={completion.undoLast}
          onDismiss={completion.dismissUndo}
        />
      )}
    </div>
  );
}
