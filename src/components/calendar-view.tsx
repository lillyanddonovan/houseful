"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { Check, ChevronLeft, ChevronRight, Clock } from "lucide-react";
import {
  AttentionBar,
  Badge,
  ButtonLink,
  ProgressBar,
  attentionTone,
} from "@/components/ui";
import {
  CALENDAR_CAP_OPTIONS,
  buildWeekPlan,
  type CalendarCap,
  type PlannedTask,
} from "@/lib/calendar";
import type { HouseholdMember, Task } from "@/lib/types";
import {
  addDays,
  cn,
  firstName,
  formatMinutes,
  startOfWeek,
  taskHeat,
} from "@/lib/utils";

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

function PlannedChip({
  entry,
  member,
}: {
  entry: PlannedTask;
  member: HouseholdMember;
}) {
  const { task, minutes, moved } = entry;
  const tone = attentionTone(taskHeat(task).score);
  const mine = task.assignees.some((person) => person.id === member.id);
  const assigneeLabel =
    task.assignees.length > 0
      ? task.assignees.map((person) => firstName(person.display_name)).join(", ")
      : "Anyone";

  return (
    <Link
      href={
        task.room_id ? `/app/rooms/${task.room_id}` : "/app/rooms/whole-house"
      }
      className={cn(
        "block rounded-xl border bg-wash/60 px-2 py-1.5 transition-colors hover:border-seaglass hover:bg-wash",
        mine ? "border-teal/40" : "border-line",
      )}
      title={`${task.title} — ${formatMinutes(minutes)}, needs attention ${taskHeat(task).score}/100${moved ? " (moved to a lighter day)" : ""}`}
    >
      <div className="flex items-center gap-1.5">
        <span className="text-[12px] leading-none" aria-hidden="true">
          {task.room?.emoji ?? "🏠"}
        </span>
        <span className="min-w-0 flex-1 truncate text-[11px] font-medium text-deep">
          {task.title}
        </span>
        <span
          className={cn("h-1.5 w-1.5 shrink-0 rounded-full", tone.bar)}
          aria-hidden="true"
        />
      </div>
      <div className="mt-1 flex items-center justify-between gap-1 text-[9px] text-muted">
        <span className="shrink-0">
          {formatMinutes(minutes)} · {task.points} pts
        </span>
        <span className="truncate text-right">{assigneeLabel}</span>
      </div>
      {moved && (
        <p className="mt-0.5 text-[8.5px] font-medium uppercase tracking-wide text-teal/70">
          Moved to a lighter day
        </p>
      )}
    </Link>
  );
}

export function CalendarView({
  tasks,
  member,
}: {
  tasks: Task[];
  member: HouseholdMember;
}) {
  const [offset, setOffset] = useState(0);
  const [cap, setCap] = useState<CalendarCap>(60);

  const weekStart = useMemo(
    () => addDays(startOfWeek(), offset * 7),
    [offset],
  );
  const plan = useMemo(
    () => buildWeekPlan(tasks, weekStart, cap),
    [tasks, weekStart, cap],
  );
  const weekEnd = addDays(weekStart, 6);

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setOffset((value) => value - 1)}
            className="flex h-9 w-9 items-center justify-center rounded-xl border border-line bg-paper text-deep transition-colors hover:border-seaglass"
            aria-label="Previous week"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <div className="min-w-[9.5rem] text-center">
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

        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[10px] font-semibold uppercase tracking-[0.14em] text-muted">
            Daily cap
          </span>
          <div className="flex rounded-full bg-wash p-0.5">
            {CALENDAR_CAP_OPTIONS.map((option) => (
              <button
                key={option}
                type="button"
                onClick={() => setCap(option)}
                className={cn(
                  "rounded-full px-2.5 py-1 text-[10.5px] font-semibold transition-colors",
                  cap === option
                    ? "bg-paper text-deep shadow-sm"
                    : "text-muted hover:text-deep",
                )}
                aria-pressed={cap === option}
              >
                {option} min
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 rounded-2xl border border-line bg-paper px-4 py-2.5 text-[10.5px] text-muted">
        <span className="inline-flex items-center gap-1.5 font-semibold text-deep">
          <Clock className="h-3.5 w-3.5 text-teal" />
          {plan.plannedCount} {plan.plannedCount === 1 ? "job" : "jobs"}
        </span>
        <span>{formatMinutes(plan.totalMinutes)} of work planned</span>
        <span>{plan.totalPoints} points available</span>
        {plan.unscheduled.length > 0 && (
          <span className="text-[#8a6138]">
            {plan.unscheduled.length} open{" "}
            {plan.unscheduled.length === 1 ? "job has" : "jobs have"} no rhythm
            or due date yet
          </span>
        )}
      </div>

      <div className="-mx-1 flex snap-x gap-2.5 overflow-x-auto px-1 pb-2 md:mx-0 md:grid md:grid-cols-7 md:gap-3 md:overflow-visible md:px-0 md:pb-0">
        {plan.days.map((day) => {
          const ratio = day.minutes / cap;
          const tone = attentionTone(Math.min(100, ratio * 100));
          return (
            <div
              key={day.key}
              className={cn(
                "flex w-[196px] shrink-0 snap-start flex-col rounded-2xl border bg-paper p-3 md:w-auto",
                day.isToday
                  ? "border-teal shadow-soft"
                  : "border-line",
                day.isPast && "bg-wash/40",
              )}
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p
                    className={cn(
                      "text-[10px] font-semibold uppercase tracking-[0.14em]",
                      day.isToday ? "text-teal" : "text-muted",
                    )}
                  >
                    {day.weekday}
                  </p>
                  <p className="font-display text-xl font-medium leading-tight text-deep">
                    {day.dayNumber}
                  </p>
                  <p className="text-[9.5px] text-muted">{day.month}</p>
                </div>
                {day.isToday && (
                  <Badge className="bg-mist text-[8.5px] text-teal">Today</Badge>
                )}
              </div>

              <div className="mt-2.5">
                <div className="flex items-center justify-between text-[9px] text-muted">
                  <span>{day.minutes} min</span>
                  <span>{cap} min cap</span>
                </div>
                <ProgressBar
                  value={Math.min(100, ratio * 100)}
                  className="mt-1 h-1.5"
                  barClassName={day.minutes > 0 ? tone.bar : undefined}
                />
              </div>

              <div className="mt-2.5 flex-1 space-y-1.5">
                {day.planned.length === 0 && day.completed.length === 0 && (
                  <p className="rounded-xl border border-dashed border-line px-2 py-3 text-center text-[9.5px] text-muted">
                    Nothing planned
                  </p>
                )}
                {day.planned.map((entry) => (
                  <PlannedChip
                    key={entry.task.id}
                    entry={entry}
                    member={member}
                  />
                ))}
                {day.completed.slice(0, 3).map((task) => (
                  <div
                    key={task.id}
                    className="flex items-center gap-1.5 rounded-lg bg-[#e7f0ef] px-2 py-1 text-[9.5px] text-[#3f6668]"
                    title={`Completed: ${task.title}`}
                  >
                    <Check className="h-2.5 w-2.5 shrink-0" />
                    <span className="truncate line-through decoration-[#3f6668]/40">
                      {task.title}
                    </span>
                  </div>
                ))}
                {day.completed.length > 3 && (
                  <p className="pl-1 text-[9px] text-muted">
                    +{day.completed.length - 3} more done
                  </p>
                )}
              </div>

              {day.planned.length > 0 && (
                <div className="mt-2 flex items-center justify-between border-t border-line/70 pt-2 text-[9px] text-muted">
                  <span>{day.points} pts</span>
                  <span className="inline-flex w-10 items-center">
                    <AttentionBar
                      score={Math.max(
                        0,
                        ...day.planned.map((entry) => taskHeat(entry.task).score),
                      )}
                      className="w-full"
                    />
                  </span>
                </div>
              )}
            </div>
          );
        })}
      </div>

      <div className="flex flex-col gap-2 text-[10.5px] leading-4 text-muted sm:flex-row sm:items-center sm:justify-between">
        <p>
          Jobs are spread across the week so no day goes over your cap. Overdue
          work rolls forward, and anything that does not fit moves to the
          lightest day.
        </p>
        <ButtonLink href="/app/rooms" variant="ghost" size="sm">
          See every room
        </ButtonLink>
      </div>
    </div>
  );
}
