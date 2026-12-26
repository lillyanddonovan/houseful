"use client";

import { useMemo } from "react";
import Link from "next/link";
import { ArrowUpRight, Crown, Medal, Star } from "lucide-react";
import {
  AttentionBar,
  Avatar,
  Card,
  ProgressBar,
} from "@/components/ui";
import type { HouseholdMember, Room, Task } from "@/lib/types";
import { AppEmoji } from "@/components/app-emoji";
import {
  cn,
  computeMemberStats,
  firstName,
  formatPoints,
  isCompletedThisWeek,
  roomHeat,
  startOfWeek,
} from "@/lib/utils";

type Period = "week" | "all";

function Panel({
  embedded,
  children,
}: {
  embedded: boolean;
  children: React.ReactNode;
}) {
  return embedded ? (
    <div className="min-w-0">{children}</div>
  ) : (
    <Card className="min-w-0 p-4">{children}</Card>
  );
}

function RankBadge({ rank }: { rank: number }) {
  if (rank === 1) {
    return (
      <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#f6f0e3] text-[#b8892f]">
        <Crown className="h-3.5 w-3.5" />
      </span>
    );
  }
  if (rank === 2) {
    return (
      <span className="flex h-6 w-6 items-center justify-center rounded-full bg-mist text-muted">
        <Medal className="h-3.5 w-3.5" />
      </span>
    );
  }
  if (rank === 3) {
    return (
      <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#f5eae6] text-[#8e4a37]">
        <Medal className="h-3.5 w-3.5" />
      </span>
    );
  }
  return (
    <span className="flex h-6 w-6 items-center justify-center text-[10.5px] font-semibold text-muted">
      {rank}
    </span>
  );
}

export function Leaderboard({
  members,
  tasks,
  currentMemberId,
  allTimeTotals,
  embedded = false,
  period = "week",
}: {
  members: HouseholdMember[];
  tasks: Task[];
  currentMemberId: string;
  allTimeTotals?: Record<string, { points: number; count: number }>;
  embedded?: boolean;
  period?: Period;
}) {
  const weekStart = useMemo(() => startOfWeek(), []);

  const rows = useMemo(() => {
    return members
      .map((member) => {
        if (period === "all" && allTimeTotals) {
          const total = allTimeTotals[member.id];
          return {
            member,
            points: total?.points ?? 0,
            count: total?.count ?? 0,
          };
        }
        let points = 0;
        let count = 0;
        for (const task of tasks) {
          if (task.status !== "done" || task.completed_by !== member.id) {
            continue;
          }
          if (period === "week" && !isCompletedThisWeek(task, weekStart)) {
            continue;
          }
          points += task.points;
          count += 1;
        }
        return { member, points, count };
      })
      .sort(
        (a, b) =>
          b.points - a.points ||
          b.count - a.count ||
          a.member.display_name.localeCompare(b.member.display_name),
      );
  }, [members, tasks, period, weekStart, allTimeTotals]);

  const best = Math.max(1, rows[0]?.points ?? 1);
  const total = rows.reduce((sum, row) => sum + row.points, 0);

  return (
    <Panel embedded={embedded}>
      <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-2">
        <div className="min-w-[8.5rem] flex-1">
          <h2 className="font-display text-lg font-medium tracking-[-0.02em] text-deep">
            Contribution
          </h2>
          <p className="text-[11px] text-muted">
            Points go to whoever finishes the task.
          </p>
        </div>
        <div className="flex max-w-full shrink-0 items-center rounded-full bg-wash p-0.5">
          {(
            [
              ["week", "This week"],
              ["all", "All time"],
            ] as const
          ).map(([value, label]) => (
            <Link
              key={value}
              href={`/app/feed?period=${value}`}
              className={cn(
                "inline-flex min-h-11 shrink-0 items-center justify-center whitespace-nowrap rounded-full px-3 text-[11.5px] font-semibold transition-colors sm:min-h-9 sm:px-3.5",
                period === value
                  ? "bg-paper text-deep shadow-sm"
                  : "text-muted hover:text-deep",
              )}
              aria-current={period === value ? "true" : undefined}
            >
              {label}
            </Link>
          ))}
        </div>
      </div>

      <ul className="mt-3 space-y-1.5">
        {rows.map(({ member, points, count }, index) => {
          const mine = member.id === currentMemberId;
          return (
            <li
              key={member.id}
              className={cn(
                "flex items-center gap-2.5 rounded-xl px-1.5 py-1.5",
                mine && "bg-wash/80",
              )}
            >
              <RankBadge rank={index + 1} />
              <Avatar member={member} size="xs" />
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <p className="truncate text-[11.5px] font-semibold text-deep">
                    {member.display_name}
                    {mine && (
                      <span className="ml-1 text-[10.5px] font-medium text-teal">
                        you
                      </span>
                    )}
                  </p>
                  <span className="shrink-0 text-[10.5px] font-semibold text-deep">
                    {formatPoints(points)} pts
                  </span>
                </div>
                <div className="mt-1 flex items-center gap-2">
                  <ProgressBar
                    value={(points / best) * 100}
                    className="h-1 flex-1"
                    label={`${member.display_name} contribution`}
                  />
                  <span className="shrink-0 text-[10.5px] text-muted">
                    {count} {count === 1 ? "task" : "tasks"}
                  </span>
                </div>
              </div>
            </li>
          );
        })}
      </ul>

      <div className="mt-3 flex items-center justify-between border-t border-line pt-2.5 text-[10px] text-muted">
        <span className="inline-flex items-center gap-1.5">
          <Star className="h-3 w-3 fill-[#d3a35d] text-[#d3a35d]" />
          {formatPoints(total)} pts in total
        </span>
        <span>{period === "week" ? "This week" : "All time"}</span>
      </div>
    </Panel>
  );
}

export function FairShareSummary({
  members,
  tasks,
  rooms,
  currentMember,
  embedded = false,
}: {
  members: HouseholdMember[];
  tasks: Task[];
  rooms: Room[];
  currentMember: HouseholdMember;
  embedded?: boolean;
}) {
  const weekStart = useMemo(() => startOfWeek(), []);
  const stats = useMemo(
    () => computeMemberStats(members, tasks, weekStart),
    [members, tasks, weekStart],
  );
  const doneThisWeek = tasks.filter((task) =>
    isCompletedThisWeek(task, weekStart),
  );
  const points = doneThisWeek.reduce((sum, task) => sum + task.points, 0);

  // Children keep their own chores and are never mixed into the adult split.
  const adults = stats
    .filter((entry) => entry.member.role !== "child")
    .sort(
      (a, b) =>
        b.completedPoints - a.completedPoints ||
        b.completedCount - a.completedCount,
    );

  const attentionRooms = rooms
    .map((room) => ({
      room,
      heat: roomHeat(tasks.filter((task) => task.room_id === room.id)),
    }))
    .filter(({ heat }) => heat.score > 0)
    .sort((a, b) => b.heat.score - a.heat.score)
    .slice(0, 2);

  return (
    <Panel embedded={embedded}>
      <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1">
        <h2 className="min-w-[10rem] flex-1 font-display text-lg font-medium tracking-[-0.02em] text-deep">
          This week at a glance
        </h2>
        <Link
          href="/app/insights"
          className="inline-flex min-h-11 shrink-0 items-center gap-1 whitespace-nowrap text-[11.5px] font-semibold text-teal hover:underline sm:min-h-8"
        >
          Full picture
          <ArrowUpRight className="h-3 w-3" />
        </Link>
      </div>

      <div className="mt-3 grid grid-cols-2 gap-2 text-center">
        <div className="rounded-xl bg-wash px-2 py-2">
          <p className="text-[10px] uppercase tracking-wide text-muted">Points done</p>
          <p className="font-display text-lg font-medium text-deep">
            {formatPoints(points)}
          </p>
        </div>
        <div className="rounded-xl bg-wash px-2 py-2">
          <p className="text-[10px] uppercase tracking-wide text-muted">Tasks done</p>
          <p className="font-display text-lg font-medium text-deep">
            {doneThisWeek.length}
          </p>
        </div>
      </div>

      <p className="mt-2.5 text-[10.5px] leading-4 text-muted">
        A snapshot of recorded contributions this week. Every household decides
        what a fair split looks like for them.
      </p>

      <div className="mt-3 border-t border-line pt-2.5">
        <p className="text-[10.5px] font-semibold uppercase tracking-[0.14em] text-muted">
          Recorded this week
        </p>
        {adults.length === 0 ? (
          <p className="mt-1.5 text-[10px] text-muted">
            Add an adult to see the weekly split.
          </p>
        ) : (
          <ul className="mt-1.5 space-y-1.5">
            {adults.map((entry) => (
              <li key={entry.member.id} className="flex items-center gap-2">
                <Avatar member={entry.member} size="xs" />
                <span className="min-w-0 flex-1 truncate text-[10.5px] text-deep">
                  {entry.member.id === currentMember.id
                    ? "You"
                    : firstName(entry.member.display_name)}
                </span>
                <span className="shrink-0 text-[10px] font-semibold text-deep">
                  {formatPoints(entry.completedPoints)} pts
                </span>
                <span className="shrink-0 text-[10.5px] text-muted">
                  {entry.completedCount}{" "}
                  {entry.completedCount === 1 ? "task" : "tasks"}
                </span>
              </li>
            ))}
          </ul>
        )}

      </div>

      {attentionRooms.length > 0 && (
        <div className="mt-3 border-t border-line pt-2.5">
          <p className="text-[10.5px] font-semibold uppercase tracking-[0.14em] text-muted">
            Worth a look
          </p>
          <ul className="mt-1.5 space-y-1.5">
            {attentionRooms.map(({ room, heat }) => (
              <li key={room.id} className="flex items-center gap-2">
                <span className="text-sm" aria-hidden="true">
                  <AppEmoji
                    emoji={room.emoji}
                    fallback={room.name.trim().charAt(0).toUpperCase()}
                  />
                </span>
                <span className="min-w-0 flex-1 truncate text-[10.5px] text-deep">
                  {room.name}
                </span>
                <span className="inline-flex w-12 shrink-0 items-center">
                  <AttentionBar
                    score={heat.score}
                    className="w-full"
                    label={`${room.name} attention`}
                  />
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </Panel>
  );
}
