"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  ArrowUpDown,
  CalendarDays,
  Check,
  ChevronRight,
  Loader2,
  Plus,
  Search,
  Star,
  X,
} from "lucide-react";
import { completeTaskAction } from "@/app/actions/tasks";
import { InvitePrompt } from "@/components/invite-prompt";
import { QuickStart } from "@/components/quick-start";
import {
  AttentionBar,
  Avatar,
  ButtonLink,
  Card,
  EmptyState,
  attentionTone,
  inputClass,
} from "@/components/ui";
import { buildWeekPlan } from "@/lib/calendar";
import {
  PLAN_WINDOW_OPTIONS,
  usePlanWindow,
  writePlanWindow,
} from "@/lib/plan-window";
import { canCompleteTask, isAdult } from "@/lib/permissions";
import type { Household, HouseholdMember, Room, Task } from "@/lib/types";
import {
  attentionLabel,
  buildShortlist,
  cn,
  effectiveDuration,
  formatMinutes,
  formatPoints,
  isCompletedThisWeek,
  roomHeat,
  startOfWeek,
} from "@/lib/utils";

type SortMode = "attention" | "name" | "tasks";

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

function RoomRow({
  href,
  emoji,
  name,
  openCount,
  score,
}: {
  href: string;
  emoji: string;
  name: string;
  openCount: number;
  score: number;
}) {
  const tone = attentionTone(score);
  return (
    <Link
      href={href}
      className="group flex items-center justify-between gap-4 rounded-2xl border border-line bg-paper px-4 py-3.5 shadow-soft transition-all hover:-translate-y-0.5 hover:border-seaglass"
    >
      <div className="flex min-w-0 flex-1 items-center gap-3">
        <span
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-wash text-xl"
          aria-hidden="true"
        >
          {emoji}
        </span>
        <div className="min-w-0">
          <p className="truncate text-[16.5px] font-semibold leading-tight text-deep">
            {name}
          </p>
          <p className="mt-0.5 truncate text-[11px] text-muted">
            {openCount === 0
              ? "Nothing waiting"
              : `${openCount} ${openCount === 1 ? "task" : "tasks"} left`}
          </p>
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-2">
        <div className="w-24 text-right sm:w-32">
          <AttentionBar score={score} />
          <p className={cn("mt-1 truncate text-[10.5px] font-medium", tone.text)}>
            {attentionLabel(score, openCount)}
          </p>
        </div>
        <ChevronRight className="h-4 w-4 shrink-0 text-muted transition-transform group-hover:translate-x-0.5 group-hover:text-deep" />
      </div>
    </Link>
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
}) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  const [sort, setSort] = useState<SortMode>("attention");
  // The time budget lives here. The Calendar reads the same value, so choosing
  // "I have 30m" on this card also decides how much the week plans per day.
  const windowMinutes = usePlanWindow();
  const [pending, startTransition] = useTransition();
  const [busyTaskId, setBusyTaskId] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const chooseWindow = (minutes: number | null) => {
    setMessage(null);
    writePlanWindow(minutes);
  };

  const weekStart = useMemo(() => startOfWeek(), []);

  const myPoints = useMemo(
    () =>
      tasks
        .filter(
          (task) => task.status === "done" && task.completed_by === member.id,
        )
        .reduce((sum, task) => sum + task.points, 0),
    [tasks, member.id],
  );

  const weekStats = useMemo(() => {
    const done = tasks.filter((task) => isCompletedThisWeek(task, weekStart));
    return {
      count: done.length,
      points: done.reduce((sum, task) => sum + task.points, 0),
    };
  }, [tasks, weekStart]);

  const today = useMemo(
    () =>
      buildWeekPlan(tasks, weekStart, 60).days.find((day) => day.isToday) ??
      null,
    [tasks, weekStart],
  );

  const shortlist = useMemo(
    () =>
      windowMinutes ? buildShortlist(tasks, member.id, windowMinutes) : null,
    [tasks, member.id, windowMinutes],
  );

  const roomRows = useMemo(() => {
    const q = query.trim().toLowerCase();
    const mapped = rooms
      .map((room) => {
        const roomTasks = tasks.filter((task) => task.room_id === room.id);
        const openCount = roomTasks.filter(
          (task) => task.status !== "done",
        ).length;
        const heat = roomHeat(roomTasks);
        return { room, openCount, heat };
      })
      .filter(({ room }) => !q || room.name.toLowerCase().includes(q));

    return mapped.sort((a, b) => {
      if (sort === "name") return a.room.name.localeCompare(b.room.name);
      if (sort === "tasks") return b.openCount - a.openCount;
      return b.heat.score - a.heat.score;
    });
  }, [rooms, tasks, query, sort]);

  const wholeHouseTasks = useMemo(
    () => tasks.filter((task) => !task.room_id),
    [tasks],
  );
  const wholeHouseOpen = wholeHouseTasks.filter(
    (task) => task.status !== "done",
  ).length;
  const wholeHouseHeat = roomHeat(wholeHouseTasks);

  const needingAttention = roomRows.filter(
    ({ openCount, heat }) => openCount > 0 && heat.score >= 65,
  ).length;

  const todayJobs = today?.planned.length ?? 0;
  const hasAreas = rooms.length > 0 || wholeHouseTasks.length > 0;

  const complete = (task: Task) => {
    setBusyTaskId(task.id);
    setMessage(null);
    startTransition(async () => {
      const result = await completeTaskAction(
        task.id,
        completionTarget(task, member),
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
    <div className="space-y-5">
      {hasAreas && (
      <div className="grid items-start gap-2.5 sm:grid-cols-2">
        <div className="rounded-2xl bg-deep p-4 text-white shadow-soft">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="text-[9.5px] font-semibold uppercase tracking-[0.18em] text-seaglass">
                {shortlist ? `Fits in ${windowMinutes} min` : "Today"}
              </p>
              <p className="mt-1 font-display text-lg font-medium leading-tight tracking-[-0.02em]">
                {shortlist
                  ? shortlist.selected.length === 0
                    ? `Nothing fits in ${windowMinutes} minutes.`
                    : `${shortlist.selected.length} ${
                        shortlist.selected.length === 1 ? "job" : "jobs"
                      } · ${formatMinutes(shortlist.totalMinutes)}`
                  : todayJobs === 0
                    ? "Nothing due — the house is resting."
                    : `${todayJobs} ${todayJobs === 1 ? "job" : "jobs"} · ${formatMinutes(
                        today?.minutes ?? 0,
                      )}`}
              </p>
            </div>
            <ButtonLink
              href="/app/calendar"
              variant="secondary"
              size="sm"
              className="h-8 shrink-0 px-2.5 text-[11px]"
            >
              <CalendarDays className="h-3.5 w-3.5" />
              Week
            </ButtonLink>
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-1">
            <button
              type="button"
              onClick={() => chooseWindow(null)}
              className={cn(
                "rounded-full px-2.5 py-1 text-[10px] font-semibold transition-colors",
                windowMinutes === null
                  ? "bg-white text-deep"
                  : "bg-white/10 text-white/70 hover:text-white",
              )}
              aria-pressed={windowMinutes === null}
            >
              Plan
            </button>
            <span className="px-0.5 text-[10px] text-white/40">|</span>
            {PLAN_WINDOW_OPTIONS.map((minutes) => (
              <button
                key={minutes}
                type="button"
                onClick={() => chooseWindow(minutes)}
                className={cn(
                  "rounded-full px-2.5 py-1 text-[10px] font-semibold transition-colors",
                  windowMinutes === minutes
                    ? "bg-white text-deep"
                    : "bg-white/10 text-white/70 hover:text-white",
                )}
                aria-pressed={windowMinutes === minutes}
              >
                I have {minutes}m
              </button>
            ))}
          </div>
          <p className="mt-1.5 text-[9px] text-white/45">
            {windowMinutes === null
              ? "The Calendar plans the same days as this card."
              : `The Calendar plans ${windowMinutes} min a day too.`}
          </p>

          {shortlist ? (
            <div className="mt-3">
              {shortlist.selected.length === 0 ? (
                <p className="rounded-xl bg-white/10 px-3 py-2.5 text-[10.5px] leading-4 text-white/70">
                  Every open job takes longer than {windowMinutes} minutes. Try a
                  bigger window, or enjoy the break.
                </p>
              ) : (
                <ul className="space-y-1.5">
                  {shortlist.selected.map((task) => {
                    const canComplete = canCompleteTask(member, household, task);
                    return (
                      <li
                        key={task.id}
                        className="flex items-center gap-2 rounded-xl bg-white/10 px-2 py-1.5"
                      >
                        <span className="text-[13px]" aria-hidden="true">
                          {task.room?.emoji ?? "🏠"}
                        </span>
                        <Link
                          href={
                            task.room_id
                              ? `/app/areas/${task.room_id}`
                              : "/app/areas/whole-house"
                          }
                          className="min-w-0 flex-1 truncate text-[11px] text-white/90 hover:underline"
                        >
                          {task.title}
                        </Link>
                        <span className="shrink-0 text-[9.5px] text-white/55">
                          {formatMinutes(effectiveDuration(task))} · {task.points}p
                        </span>
                        <button
                          type="button"
                          onClick={() => complete(task)}
                          disabled={
                            !canComplete ||
                            (pending && busyTaskId === task.id)
                          }
                          className="shrink-0 rounded-lg bg-white px-2 py-1 text-[9.5px] font-semibold text-deep transition-opacity disabled:opacity-40"
                        >
                          {pending && busyTaskId === task.id ? (
                            <Loader2 className="h-3 w-3 animate-spin" />
                          ) : (
                            <Check className="h-3 w-3" strokeWidth={3} />
                          )}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}

              <p className="mt-2 text-[9.5px] text-white/55">
                {formatPoints(shortlist.totalPoints)} pts available
                {shortlist.waiting.length > 0
                  ? ` · ${shortlist.waiting.length} more waiting for a longer window`
                  : ""}
              </p>
            </div>
          ) : (
            <>
              {todayJobs > 0 && (
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {today?.planned.slice(0, 4).map(({ task }) => (
                    <span
                      key={task.id}
                      className="inline-flex max-w-full items-center gap-1 rounded-full bg-white/10 px-2.5 py-1 text-[10px] text-white/90"
                    >
                      <span aria-hidden="true">{task.room?.emoji ?? "🏠"}</span>
                      <span className="truncate">{task.title}</span>
                    </span>
                  ))}
                  {(today?.planned.length ?? 0) > 4 && (
                    <span className="inline-flex items-center rounded-full bg-white/10 px-2.5 py-1 text-[10px] text-white/70">
                      +{(today?.planned.length ?? 0) - 4} more
                    </span>
                  )}
                </div>
              )}
              <p className="mt-2.5 text-[10px] text-seaglass">
                {today && today.completed.length > 0
                  ? `${today.completed.length} finished today`
                  : "Nothing finished yet today"}
              </p>
            </>
          )}

          {message && (
            <p className="mt-2 rounded-lg bg-white/10 px-2.5 py-1.5 text-[10px] text-[#ffd9cf]">
              {message}
            </p>
          )}
        </div>

        <div className="rounded-2xl border border-line bg-paper p-4 shadow-soft">
          <p className="text-[9.5px] font-semibold uppercase tracking-[0.18em] text-muted">
            This week
          </p>
          <p className="mt-1 font-display text-lg font-medium leading-tight tracking-[-0.02em] text-deep">
            {formatPoints(weekStats.points)} pts · {weekStats.count}{" "}
            {weekStats.count === 1 ? "job" : "jobs"}
          </p>
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-[10px] text-muted">
              <Star className="h-3 w-3 fill-[#d3a35d] text-[#d3a35d]" />
              {myPoints} pts earned by you
            </span>
            <span
              className={cn(
                "shrink-0 rounded-full px-2 py-1 text-[9.5px] font-semibold",
                needingAttention > 0
                  ? "bg-[#f7eae5] text-[#98543f]"
                  : "bg-mist text-teal",
              )}
            >
              {needingAttention > 0
                ? `${needingAttention} areas need attention`
                : "All areas on track"}
            </span>
          </div>
        </div>
      </div>
      )}

      {memberCount <= 1 && (
        <InvitePrompt inviteCode={inviteCode} householdName={householdName} />
      )}

      {hasAreas && (
      <div className="flex items-center justify-between gap-2">
        {searchOpen ? (
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
            <input
              type="search"
              value={query}
              autoFocus
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search areas…"
              className={cn(inputClass, "pl-10 pr-10")}
              aria-label="Search areas"
            />
            <button
              type="button"
              onClick={() => {
                setQuery("");
                setSearchOpen(false);
              }}
              className="absolute right-2 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-lg text-muted hover:bg-mist hover:text-deep"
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
            aria-label="Search areas"
          >
            <Search className="h-4 w-4" />
          </button>
        )}

        <div className="flex items-center gap-2">
          <label className="inline-flex items-center gap-1.5 rounded-xl border border-line bg-paper px-3 py-2 text-[11.5px] font-medium text-deep">
            <ArrowUpDown className="h-3.5 w-3.5 text-muted" />
            <select
              value={sort}
              onChange={(event) => setSort(event.target.value as SortMode)}
              className="bg-transparent text-[11.5px] font-medium text-deep focus:outline-none"
              aria-label="Sort areas"
            >
              <option value="attention">Needs attention</option>
              <option value="name">A – Z</option>
              <option value="tasks">Most tasks</option>
            </select>
          </label>
          <ButtonLink href="/app/setup" size="sm" className="hidden sm:inline-flex">
            <Plus className="h-3.5 w-3.5" />
            Add area
          </ButtonLink>
        </div>
      </div>
      )}

      {roomRows.length === 0 && wholeHouseTasks.length === 0 ? (
        query ? (
          <Card className="p-6">
            <EmptyState
              title="No matching areas"
              description="Try another area name or clear your search."
            />
          </Card>
        ) : (
          <QuickStart householdName={householdName} />
        )
      ) : (
        <div className="space-y-2.5 pb-16 sm:pb-0">
          {roomRows.map(({ room, openCount, heat }) => (
            <RoomRow
              key={room.id}
              href={`/app/areas/${room.id}`}
              emoji={room.emoji}
              name={room.name}
              openCount={openCount}
              score={heat.score}
            />
          ))}

          {wholeHouseTasks.length > 0 && !query.trim() && (
            <RoomRow
              href="/app/areas/whole-house"
              emoji="🏠"
              name="Whole house"
              openCount={wholeHouseOpen}
              score={wholeHouseHeat.score}
            />
          )}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
        {hasAreas && (
          <ButtonLink href="/app/areas" variant="ghost" size="sm">
            Manage &amp; edit areas
          </ButtonLink>
        )}

        {showKids && kids.length > 0 && (
          <Link
            href="/app/kids"
            className="inline-flex items-center gap-2 rounded-2xl border border-[#eadfc8] bg-[#f6f0e3] px-3 py-1.5 text-[11px] font-semibold text-[#7c6744] transition-colors hover:border-[#d3a35d]"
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

      {hasAreas && (
        <Link
          href="/app/setup"
          className="fixed bottom-24 right-5 z-20 flex h-14 w-14 items-center justify-center rounded-full bg-teal text-white shadow-[0_18px_40px_-14px_rgba(48,75,80,0.65)] transition-transform active:scale-95 sm:hidden"
          aria-label="Add an area"
        >
          <Plus className="h-6 w-6" />
        </Link>
      )}
    </div>
  );
}
