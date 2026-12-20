import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ChevronLeft, ChevronRight } from "lucide-react";
import { ButtonLink, Card } from "@/components/ui";
import { requireHousehold } from "@/lib/auth";
import { getHouseholdTask } from "@/lib/data";
import { canEditTask } from "@/lib/permissions";
import { safeReturnTo, withQuery } from "@/lib/return-to";
import type { Task } from "@/lib/types";
import {
  addDays,
  cn,
  formatDate,
  formatWeekday,
  isFixedDayTask,
  startOfWeek,
  taskFrequencyLabel,
  taskHeat,
  toDateKey,
  todayKey,
} from "@/lib/utils";

export const metadata = { title: "Move task" };

function resolveNavigationMonth(value: string | undefined, now = new Date()) {
  const match =
    typeof value === "string"
      ? /^(\d{4})-(0[1-9]|1[0-2])$/.exec(value)
      : null;
  if (match) {
    const year = Number(match[1]);
    const monthIndex = Number(match[2]) - 1;
    if (year >= 2000 && year <= 2100) {
      return new Date(year, monthIndex, 1, 12, 0, 0, 0);
    }
  }
  return new Date(now.getFullYear(), now.getMonth(), 1, 12, 0, 0, 0);
}

function monthKey(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
}

function shiftMonth(date: Date, delta: number) {
  return new Date(date.getFullYear(), date.getMonth() + delta, 1, 12, 0, 0, 0);
}

function calendarDays(month: Date) {
  const start = startOfWeek(month);
  const monthIndex = month.getMonth();
  const days: Date[] = [];
  let cursor = addDays(start, 0);
  for (let index = 0; index < 42; index += 1) {
    days.push(cursor);
    cursor = addDays(cursor, 1);
  }
  let count = 42;
  while (
    count > 28 &&
    days
      .slice(count - 7, count)
      .every((day) => day.getMonth() !== monthIndex)
  ) {
    count -= 7;
  }
  return days.slice(0, count);
}

function MoveCalendar({
  task,
  month,
  returnTo,
}: {
  task: Task;
  month: Date;
  returnTo: string;
}) {
  const days = calendarDays(month);
  const weekStart = startOfWeek(month);
  const weekdays = Array.from({ length: 7 }, (_, index) =>
    formatWeekday(addDays(weekStart, index)),
  );
  const today = todayKey();
  const monthLabel = new Intl.DateTimeFormat("en-GB", {
    month: "long",
    year: "numeric",
  }).format(month);
  const monthHref = (target: Date) =>
    withQuery(`/app/tasks/${task.id}/move`, {
      returnTo,
      month: monthKey(target),
    }) +
    `#move-calendar`;

  return (
    <div id="move-calendar" className="mt-4 scroll-mt-4 rounded-2xl border border-line bg-wash/40 p-3">
      <div className="flex items-center justify-between gap-2">
        <Link
          href={monthHref(shiftMonth(month, -1))}
          aria-label={`Previous month, ${monthKey(shiftMonth(month, -1))}`}
          className="flex h-11 w-11 items-center justify-center rounded-xl border border-line bg-paper text-muted transition-colors hover:border-seaglass hover:bg-wash hover:text-deep focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal"
        >
          <ChevronLeft className="h-4 w-4" aria-hidden="true" />
        </Link>
        <p aria-live="polite" className="text-[12.5px] font-semibold text-deep">
          {monthLabel}
        </p>
        <Link
          href={monthHref(shiftMonth(month, 1))}
          aria-label={`Next month, ${monthKey(shiftMonth(month, 1))}`}
          className="flex h-11 w-11 items-center justify-center rounded-xl border border-line bg-paper text-muted transition-colors hover:border-seaglass hover:bg-wash hover:text-deep focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal"
        >
          <ChevronRight className="h-4 w-4" aria-hidden="true" />
        </Link>
      </div>

      <div
        className="mt-2 grid grid-cols-7 gap-1 text-center text-[10px] font-semibold uppercase tracking-[0.08em] text-muted"
        aria-hidden="true"
      >
        {weekdays.map((day, index) => (
          <span key={`${day}-${index}`} className="py-1">
            {day}
          </span>
        ))}
      </div>

      <div className="mt-1 grid grid-cols-7 gap-1">
        {days.map((day) => {
          const key = toDateKey(day);
          const selected = key === task.due_date;
          const isToday = key === today;
          const inMonth = day.getMonth() === month.getMonth();
          const label = formatDate(key, {
            weekday: "long",
            day: "numeric",
            month: "long",
            year: "numeric",
          });
          return (
            <form
              key={key}
              action="/app/move-task"
              method="post"
            >
              <input type="hidden" name="taskId" value={task.id} />
              <input type="hidden" name="date" value={key} />
              <input type="hidden" name="returnTo" value={returnTo} />
              <button
                type="submit"
                aria-label={`Move to ${label}`}
                aria-current={selected ? "date" : undefined}
                className={cn(
                  "flex h-10 w-full items-center justify-center rounded-xl text-[12px] font-semibold tabular-nums transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal",
                  selected
                    ? "bg-teal text-white hover:bg-teal"
                    : isToday
                      ? "border border-teal bg-paper text-deep hover:bg-wash"
                      : inMonth
                        ? "text-deep hover:bg-wash"
                        : "text-muted hover:bg-wash",
                )}
              >
                {day.getDate()}
              </button>
            </form>
          );
        })}
      </div>

      <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-line/70 pt-2">
        <form action="/app/move-task" method="post">
          <input type="hidden" name="taskId" value={task.id} />
          <input type="hidden" name="date" value={today} />
          <input type="hidden" name="returnTo" value={returnTo} />
          <button
            type="submit"
            className="min-h-11 rounded-xl px-2.5 text-[11px] font-semibold text-teal transition-colors hover:bg-paper hover:text-deep focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal"
          >
            Move to today
          </button>
        </form>
        {task.due_date && (
          <form action="/app/move-task" method="post">
            <input type="hidden" name="taskId" value={task.id} />
            <input type="hidden" name="date" value="" />
            <input type="hidden" name="returnTo" value={returnTo} />
            <button
              type="submit"
              className="min-h-11 rounded-xl px-2.5 text-[11px] font-semibold text-clay transition-colors hover:bg-paper focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal"
            >
              Clear date
            </button>
          </form>
        )}
      </div>
    </div>
  );
}

export default async function MoveTaskPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ returnTo?: string; month?: string; error?: string }>;
}) {
  const [{ id }, query] = await Promise.all([params, searchParams]);
  const { supabase, household, member } = await requireHousehold();
  const task = await getHouseholdTask(supabase, household.id, id);
  if (!task) notFound();

  const fallback = task.room_id
    ? `/app/areas/${task.room_id}?view=all`
    : "/app/areas/whole-house?view=all";
  const returnTo = safeReturnTo(query.returnTo, fallback);
  const month = resolveNavigationMonth(query.month);
  const error = query.error?.slice(0, 260);
  const canEdit = canEditTask(
    member,
    household,
    task,
    member.user_id ?? "",
  );
  const heat = taskHeat(task);
  const fixedDay = isFixedDayTask(task);
  const done = task.status === "done";

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <ButtonLink href={returnTo} variant="ghost" size="sm">
        <ArrowLeft className="h-4 w-4" />
        Back
      </ButtonLink>

      <Card className="p-5">
        <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-teal">
          Move task
        </p>
        <h1 className="mt-1 font-display text-2xl font-medium tracking-[-0.03em] text-deep">
          {task.title}
        </h1>
        <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-muted">
          <span>{taskFrequencyLabel(task)}</span>
          <span aria-hidden="true">·</span>
          <span className="font-semibold text-deep">{heat.label}</span>
          <span aria-hidden="true">·</span>
          <span>
            Current date{" "}
            {task.due_date
              ? formatDate(task.due_date, {
                  weekday: "short",
                  day: "numeric",
                  month: "short",
                  year: "numeric",
                })
              : "not set"}
          </span>
        </div>
        <p className="mt-3 text-[11.5px] leading-5 text-muted">
          Pick a new day and the task’s status and area group will update using
          its rhythm. Moving a task does not change who it belongs to.
        </p>

        {error && (
          <p
            role="alert"
            className="mt-3 rounded-xl bg-[#f7eae5] px-3.5 py-2.5 text-[12px] leading-5 text-[#98543f]"
          >
            {error}
          </p>
        )}

        {!canEdit ? (
          <p className="mt-4 rounded-xl bg-wash px-3.5 py-3 text-[12px] leading-5 text-muted">
            You do not have permission to move this task.
          </p>
        ) : done ? (
          <p className="mt-4 rounded-xl bg-wash px-3.5 py-3 text-[12px] leading-5 text-muted">
            This task is already finished, so it does not need a new date.
          </p>
        ) : fixedDay ? (
          <p className="mt-4 rounded-xl bg-wash px-3.5 py-3 text-[12px] leading-5 text-muted">
            This task is tied to a fixed day. Complete it and the next one will
            land on the same day.
          </p>
        ) : (
          <MoveCalendar task={task} month={month} returnTo={returnTo} />
        )}

        <div className="mt-4 flex flex-wrap gap-2 border-t border-line/70 pt-4">
          <ButtonLink href={returnTo} variant="secondary" size="sm">
            Back to tasks
          </ButtonLink>
        </div>
      </Card>
    </div>
  );
}
