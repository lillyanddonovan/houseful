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
  completeTaskAction,
  rescheduleTaskAction,
} from "@/app/actions/tasks";
import { ButtonLink, ProgressBar, attentionTone } from "@/components/ui";
import { buildWeekPlan } from "@/lib/calendar";
import { DEFAULT_PLAN_MINUTES, usePlanWindow } from "@/lib/plan-window";
import { isAdult } from "@/lib/permissions";
import type { HouseholdMember, Task } from "@/lib/types";
import {
  addDays,
  buildShortlist,
  cn,
  effectiveDuration,
  firstName,
  formatDateTime,
  formatMinutes,
  startOfWeek,
  taskHeat,
} from "@/lib/utils";

const LONG_PRESS_MS = 420;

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

export function CalendarView({
  tasks,
  member,
}: {
  tasks: Task[];
  member: HouseholdMember;
}) {
  const router = useRouter();
  const [offset, setOffset] = useState(0);
  const windowMinutes = usePlanWindow() ?? DEFAULT_PLAN_MINUTES;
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
  const [completingId, setCompletingId] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const [completing, startComplete] = useTransition();

  const pressTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pressOrigin = useRef<{ x: number; y: number } | null>(null);
  const suppressClick = useRef(false);

  useEffect(() => {
    return () => {
      if (pressTimer.current) clearTimeout(pressTimer.current);
    };
  }, []);

  const weekStart = useMemo(
    () => addDays(startOfWeek(), offset * 7),
    [offset],
  );
  const plan = useMemo(
    () =>
      buildWeekPlan(tasks, weekStart, windowMinutes, new Date(), member.id),
    [tasks, weekStart, windowMinutes, member.id],
  );
  const weekEnd = addDays(weekStart, 6);

  const fitsToday = useMemo(
    () => buildShortlist(tasks, member.id, windowMinutes),
    [tasks, member.id, windowMinutes],
  );

  const completionTarget = (task: Task) => {
    if (task.assignees.some((person) => person.id === member.id)) {
      return member.id;
    }
    if (
      isAdult(member) &&
      task.assignees.length === 1 &&
      task.assignees[0].role === "child"
    ) {
      return task.assignees[0].id;
    }
    return member.id;
  };

  const complete = (task: Task) => {
    setCompletingId(task.id);
    setMessage(null);
    startComplete(async () => {
      const result = await completeTaskAction(
        task.id,
        completionTarget(task),
      );
      setCompletingId(null);
      if (result?.error) {
        setMessage(result.error);
        return;
      }
      router.refresh();
    });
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

  const moveTo = (dateKey: string) => {
    if (!moving) return;
    if (dateKey === moving.fromKey) {
      setMoving(null);
      return;
    }
    const task = moving.task;
    setMoving(null);
    setExpandedId(null);
    startTransition(async () => {
      const result = await rescheduleTaskAction(task.id, dateKey);
      if (result?.error) {
        setMessage(result.error);
        return;
      }
      setMessage(null);
      setLastMove({
        taskId: task.id,
        previousDue: task.due_date ?? null,
        title: task.title,
      });
      router.refresh();
    });
  };

  const undoMove = () => {
    if (!lastMove) return;
    startTransition(async () => {
      const result = await rescheduleTaskAction(
        lastMove.taskId,
        lastMove.previousDue,
      );
      if (result?.error) {
        setMessage(result.error);
        return;
      }
      setLastMove(null);
      setMessage(null);
      router.refresh();
    });
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setOffset((value) => value - 1)}
            className="flex h-9 w-9 items-center justify-center rounded-xl border border-line bg-paper text-deep transition-colors hover:border-seaglass"
            aria-label="Previous week"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <div className="min-w-[8.5rem] text-center">
            <p className="text-[13px] font-semibold text-deep">
              {weekLabel(weekStart, weekEnd)}
            </p>
            <p className="text-[10px] text-muted">
              {offset === 0
                ? "This week"
                : offset === 1
                  ? "Next week"
                  : offset === -1
                    ? "Last week"
                    : `${Math.abs(offset)} weeks ${offset > 0 ? "ahead" : "back"}`}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setOffset((value) => value + 1)}
            className="flex h-9 w-9 items-center justify-center rounded-xl border border-line bg-paper text-deep transition-colors hover:border-seaglass"
            aria-label="Next week"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
          {offset !== 0 && (
            <button
              type="button"
              onClick={() => setOffset(0)}
              className="rounded-xl border border-line bg-paper px-3 py-2 text-[11px] font-semibold text-deep transition-colors hover:border-seaglass"
            >
              Today
            </button>
          )}
        </div>

        <Link
          href="/app"
          className="inline-flex items-center gap-1.5 rounded-full border border-line bg-paper px-3 py-1.5 text-[10.5px] font-medium text-muted transition-colors hover:border-seaglass hover:text-deep"
          title="Your daily time budget is set on the Areas tab"
        >
          <Clock className="h-3.5 w-3.5 text-teal" />
          Planning {windowMinutes} min a day
          <span className="text-seaglass">·</span>
          <span className="font-semibold text-teal">Change in Areas</span>
        </Link>
      </div>

      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[10.5px] text-muted">
        <span className="inline-flex items-center gap-1.5 font-semibold text-deep">
          {pending ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin text-teal" />
          ) : (
            <Clock className="h-3.5 w-3.5 text-teal" />
          )}
          {plan.plannedCount} {plan.plannedCount === 1 ? "job" : "jobs"}
        </span>
        <span>{formatMinutes(plan.totalMinutes)} of work</span>
        <span>{plan.totalPoints} pts</span>
        <span className="text-seaglass">·</span>
        <span>Hold a job and push it to another day</span>
      </div>

      {moving && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-teal/40 bg-mist px-3.5 py-2.5 text-[11.5px] text-deep">
          <span className="inline-flex min-w-0 items-center gap-2">
            <GripVertical className="h-4 w-4 shrink-0 text-teal" />
            <span className="truncate">
              Moving <strong className="font-semibold">{moving.task.title}</strong>{" "}
              — tap a day.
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
            Every open job takes longer than this window. Try a bigger one on the
            Areas tab, or enjoy the break.
          </p>
        ) : (
          <ul className="mt-2 flex flex-wrap gap-1.5">
            {fitsToday.selected.map((task) => (
              <li
                key={task.id}
                className="inline-flex max-w-full items-center gap-1.5 rounded-full border border-line bg-wash/70 py-1 pl-2 pr-1 text-[10.5px] text-deep"
              >
                <span aria-hidden="true">{task.room?.emoji ?? "🏠"}</span>
                <button
                  type="button"
                  onClick={() => setExpandedId(task.id)}
                  className="max-w-[11rem] truncate font-medium hover:underline"
                >
                  {task.title}
                </button>
                <span className="shrink-0 text-[9px] text-muted">
                  {formatMinutes(effectiveDuration(task))}
                </span>
                <button
                  type="button"
                  onClick={() => complete(task)}
                  disabled={completing && completingId === task.id}
                  className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-teal text-white transition-opacity disabled:opacity-50"
                  aria-label={`Complete ${task.title}`}
                >
                  {completing && completingId === task.id ? (
                    <Loader2 className="h-2.5 w-2.5 animate-spin" />
                  ) : (
                    <Check className="h-2.5 w-2.5" strokeWidth={3} />
                  )}
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="-mx-1 flex snap-x gap-2 overflow-x-auto px-1 pb-2 md:mx-0 md:grid md:grid-cols-7 md:gap-2.5 md:overflow-visible md:px-0 md:pb-0">
        {plan.days.map((day) => {
          const ratio = windowMinutes > 0 ? day.minutes / windowMinutes : 0;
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
              <div className="flex items-baseline justify-between gap-1">
                <p
                  className={cn(
                    "text-[9.5px] font-semibold uppercase tracking-[0.14em]",
                    day.isToday ? "text-teal" : "text-muted",
                  )}
                >
                  {day.weekday}
                  {day.isToday && " · Today"}
                </p>
                <p
                  className={cn(
                    "text-[9.5px] font-medium tabular-nums",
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
              <ProgressBar
                value={Math.min(100, ratio * 100)}
                className="mt-1 h-1"
                barClassName={day.minutes > 0 ? tone.bar : undefined}
              />

              <div className="mt-2 flex-1 space-y-1">
                {day.planned.length === 0 && day.completed.length === 0 && (
                  <p className="rounded-lg border border-dashed border-line px-2 py-2 text-center text-[9px] text-muted">
                    Free
                  </p>
                )}

                {day.planned.map((entry) => {
                  const { task, minutes, moved } = entry;
                  const expanded = expandedId === task.id;
                  const mine = task.assignees.some(
                    (person) => person.id === member.id,
                  );
                  const assigneeLabel =
                    task.assignees.length > 0
                      ? task.assignees
                          .map((person) => firstName(person.display_name))
                          .join(", ")
                      : "Anyone";
                  return (
                    <div key={task.id}>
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
                          setExpandedId(expanded ? null : task.id);
                        }}
                        className={cn(
                          "flex w-full select-none items-center gap-1.5 rounded-lg border px-1.5 py-1 text-left transition-colors",
                          expanded
                            ? "border-teal bg-mist"
                            : "border-transparent bg-wash/70 hover:border-seaglass hover:bg-wash",
                          mine && !expanded && "border-teal/30",
                        )}
                        style={{ WebkitTouchCallout: "none" }}
                        title={`${task.title} — ${formatMinutes(minutes)}. Tap for details, hold to move.`}
                        aria-expanded={expanded}
                      >
                        <span
                          className="text-[11px] leading-none"
                          aria-hidden="true"
                        >
                          {task.room?.emoji ?? "🏠"}
                        </span>
                        <span className="min-w-0 flex-1 truncate text-[10.5px] font-medium text-deep">
                          {task.title}
                        </span>
                        <span className="shrink-0 text-[9px] tabular-nums text-muted">
                          {formatMinutes(minutes)}
                        </span>
                      </button>

                      {expanded && (
                        <div className="mt-1 rounded-lg border border-line bg-paper px-2 py-1.5 text-[9.5px] leading-4 text-muted">
                          <p className="flex flex-wrap items-center gap-x-1.5 text-deep">
                            <span className="font-semibold">
                              {formatMinutes(minutes)}
                            </span>
                            <span className="text-seaglass">·</span>
                            <span>{task.points} pts</span>
                            <span className="text-seaglass">·</span>
                            <span className="truncate">{assigneeLabel}</span>
                          </p>
                          <p className="truncate">
                            {task.room?.name ?? "Whole house"}
                            {task.last_completed_at
                              ? ` · last done ${formatDateTime(task.last_completed_at)}`
                              : " · not done yet"}
                          </p>
                          {moved && (
                            <p className="text-teal/80">
                              Balanced onto this day to keep the week even.
                            </p>
                          )}
                          <div className="mt-1 flex items-center gap-2">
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
                              onClick={() => {
                                setExpandedId(null);
                                setMessage(null);
                                setMoving({ task, fromKey: day.key });
                              }}
                              className="font-semibold text-teal hover:underline"
                            >
                              Move
                            </button>
                            <span
                              className={cn(
                                "ml-auto h-1.5 w-6 rounded-full",
                                attentionTone(taskHeat(task).score).bar,
                              )}
                              aria-hidden="true"
                            />
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}

                {day.completed.length > 0 && (
                  <p
                    className="flex items-center gap-1 px-0.5 text-[9px] text-[#3f6668]"
                    title={day.completed.map((task) => task.title).join(", ")}
                  >
                    <Check className="h-2.5 w-2.5 shrink-0" strokeWidth={3} />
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

      <div className="flex flex-col gap-2 text-[10.5px] leading-4 text-muted sm:flex-row sm:items-center sm:justify-between">
        <p>
          Tap a job for the details. Hold one and tap a day to move it. Today
          uses the same time budget as the Areas tab.
        </p>
        <ButtonLink href="/app/areas" variant="ghost" size="sm">
          See every area
        </ButtonLink>
      </div>

      {plan.unscheduled.length > 0 && (
        <p className="text-[10px] text-[#8a6138]">
          {plan.unscheduled.length} open{" "}
          {plan.unscheduled.length === 1 ? "job has" : "jobs have"} no rhythm or
          due date yet.
        </p>
      )}
    </div>
  );
}
