"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  Check,
  Clock,
  Flame,
  Loader2,
  Sparkles,
  Star,
  Timer,
} from "lucide-react";
import { completeTaskAction } from "@/app/actions/tasks";
import { Badge, Button, ProgressBar } from "@/components/ui";
import { HEAT_META, SHORTLIST_TIME_OPTIONS } from "@/lib/constants";
import { canCompleteTask, isAdult } from "@/lib/permissions";
import type { Household, HouseholdMember, Task } from "@/lib/types";
import {
  buildShortlist,
  cn,
  effectiveDuration,
  formatMinutes,
  formatPoints,
  taskHeat,
} from "@/lib/utils";

function completionTarget(task: Task, currentMember: HouseholdMember) {
  if (task.assignees.some((member) => member.id === currentMember.id)) {
    return currentMember.id;
  }
  if (
    isAdult(currentMember) &&
    task.assignees.length === 1 &&
    task.assignees[0].role === "child"
  ) {
    return task.assignees[0].id;
  }
  return currentMember.id;
}

const timeLabel = (minutes: number) =>
  minutes < 60 ? `${minutes}m` : minutes === 60 ? "1 hr" : `${minutes / 60} hr`;

export function DailyShortlist({
  tasks,
  currentMember,
  household,
}: {
  tasks: Task[];
  currentMember: HouseholdMember;
  household: Household;
}) {
  const router = useRouter();
  const [minutes, setMinutes] = useState(30);
  const [pending, startTransition] = useTransition();
  const [busyTaskId, setBusyTaskId] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const shortlist = useMemo(
    () => buildShortlist(tasks, currentMember.id, minutes),
    [tasks, currentMember.id, minutes],
  );

  const openCount = tasks.filter((task) => task.status !== "done").length;

  const complete = (task: Task) => {
    setBusyTaskId(task.id);
    setMessage(null);
    startTransition(async () => {
      const result = await completeTaskAction(
        task.id,
        completionTarget(task, currentMember),
      );
      setBusyTaskId(null);
      if (result?.error) {
        setMessage(result.error);
        return;
      }
      router.refresh();
    });
  };

  return (
    <section className="overflow-hidden rounded-[26px] border border-line bg-paper shadow-soft">
      <div className="flex flex-col gap-4 border-b border-line bg-wash/50 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-deep text-seaglass">
            <Timer className="h-5 w-5" />
          </span>
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-teal">
              Today’s shortlist
            </p>
            <h2 className="mt-0.5 font-display text-xl font-medium tracking-[-0.02em] text-deep">
              What fits in the time you have?
            </h2>
            <p className="mt-0.5 text-[11px] leading-4 text-muted">
              Worked out on this device from the house’s rhythms. No AI, no
              guesswork.
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {SHORTLIST_TIME_OPTIONS.map((option) => (
            <button
              key={option}
              type="button"
              onClick={() => setMinutes(option)}
              className={cn(
                "rounded-lg px-2.5 py-1.5 text-[11px] font-semibold transition-all",
                minutes === option
                  ? "bg-deep text-white shadow-soft"
                  : "bg-paper text-muted hover:text-deep",
              )}
            >
              {timeLabel(option)}
            </button>
          ))}
        </div>
      </div>

      <div className="px-5 py-4">
        {message && (
          <p
            role="alert"
            className="mb-3 rounded-xl bg-[#f7eae5] px-3.5 py-2.5 text-[11.5px] text-[#98543f]"
          >
            {message}
          </p>
        )}

        {shortlist.selected.length === 0 ? (
          <div className="flex flex-col items-start gap-2 rounded-2xl bg-wash px-4 py-5">
            <p className="flex items-center gap-2 text-[12px] font-semibold text-deep">
              <Sparkles className="h-4 w-4 text-teal" />
              {openCount === 0
                ? "Nothing needs doing right now."
                : `Nothing fits neatly into ${minutes} minutes.`}
            </p>
            <p className="text-[11px] leading-5 text-muted">
              {openCount === 0
                ? "The house is resting. Add a job when something comes up, or enjoy the quiet."
                : "Try a longer window, or pick something small from the list below when you have a spare moment."}
            </p>
          </div>
        ) : (
          <div className="space-y-2">
            {shortlist.selected.map((task) => {
              const heat = taskHeat(task);
              const heatMeta = HEAT_META[heat.tone];
              const canComplete = canCompleteTask(
                currentMember,
                household,
                task,
              );
              const isMine = task.assignees.some(
                (member) => member.id === currentMember.id,
              );
              return (
                <div
                  key={task.id}
                  className="flex items-center gap-3 rounded-2xl border border-line bg-paper px-3 py-2.5"
                >
                  <span
                    className={cn(
                      "flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-sm",
                      task.room
                        ? "bg-wash"
                        : "bg-mist",
                    )}
                    aria-hidden="true"
                  >
                    {task.room?.emoji ?? "🏠"}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                      <p className="truncate text-[12.5px] font-semibold text-deep">
                        {task.title}
                      </p>
                      <Badge className={cn("text-[9px]", heatMeta.badge)}>
                        <Flame className="h-2.5 w-2.5" />
                        {heat.label}
                      </Badge>
                      {!isMine && (
                        <Badge className="bg-[#f7eee8] text-[9px] text-[#b86b55]">
                          unclaimed
                        </Badge>
                      )}
                    </div>
                    <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[10px] text-muted">
                      <span className="inline-flex items-center gap-1">
                        <Clock className="h-3 w-3" />
                        {formatMinutes(effectiveDuration(task))}
                      </span>
                      <span className="h-0.5 w-0.5 rounded-full bg-seaglass" />
                      <span>{task.room ? `${task.room.emoji} ${task.room.name}` : "Whole house"}</span>
                      <span className="h-0.5 w-0.5 rounded-full bg-seaglass" />
                      <span>{heat.lastDoneLabel}</span>
                    </p>
                  </div>
                  <span className="hidden items-center gap-1 text-[10px] font-semibold text-[#7c6744] sm:inline-flex">
                    <Star className="h-3 w-3 fill-[#d3a35d] text-[#d3a35d]" />
                    {task.points}
                  </span>
                  <Button
                    type="button"
                    size="sm"
                    variant={canComplete ? "primary" : "secondary"}
                    disabled={!canComplete || (pending && busyTaskId === task.id)}
                    onClick={() => complete(task)}
                  >
                    {pending && busyTaskId === task.id ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Check className="h-3.5 w-3.5" />
                    )}
                    Done
                  </Button>
                </div>
              );
            })}
          </div>
        )}

        <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-1 items-center gap-3">
            <ProgressBar
              value={
                minutes > 0
                  ? (shortlist.totalMinutes / minutes) * 100
                  : 0
              }
              className="h-1.5 max-w-48 flex-1"
            />
            <span className="shrink-0 text-[10px] text-muted">
              {shortlist.selected.length} job
              {shortlist.selected.length === 1 ? "" : "s"} ·{" "}
              {formatMinutes(shortlist.totalMinutes)} of {timeLabel(minutes)}
            </span>
          </div>
          <div className="flex items-center gap-2 text-[10px] text-muted">
            <Badge className="bg-[#f6f0e3] text-[10px] text-[#7c6744]">
              <Star className="h-2.5 w-2.5 fill-[#d3a35d] text-[#d3a35d]" />
              {formatPoints(shortlist.totalPoints)} pts
            </Badge>
            {shortlist.waiting.length > 0 && (
              <span>
                {shortlist.waiting.length} waiting for another window
              </span>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
