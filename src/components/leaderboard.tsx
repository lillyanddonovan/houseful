"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  ArrowUpRight,
  Crown,
  Loader2,
  Medal,
  Scale,
  Star,
} from "lucide-react";
import { reassignTaskAction } from "@/app/actions/tasks";
import {
  AttentionBar,
  Avatar,
  Card,
  ProgressBar,
} from "@/components/ui";
import type { HouseholdMember, Room, Task } from "@/lib/types";
import {
  balanceScore,
  cn,
  computeMemberStats,
  firstName,
  formatPoints,
  isCompletedThisWeek,
  roomHeat,
  startOfWeek,
} from "@/lib/utils";

type Period = "week" | "all";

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
}: {
  members: HouseholdMember[];
  tasks: Task[];
  currentMemberId: string;
}) {
  const [period, setPeriod] = useState<Period>("week");
  const weekStart = useMemo(() => startOfWeek(), []);

  const rows = useMemo(() => {
    return members
      .map((member) => {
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
  }, [members, tasks, period, weekStart]);

  const best = Math.max(1, rows[0]?.points ?? 1);
  const total = rows.reduce((sum, row) => sum + row.points, 0);

  return (
    <Card className="p-4">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h2 className="font-display text-lg font-medium tracking-[-0.02em] text-deep">
            Contribution
          </h2>
          <p className="text-[10px] text-muted">
            Points go to whoever finishes the job.
          </p>
        </div>
        <div className="flex rounded-full bg-wash p-0.5">
          {(
            [
              ["week", "This week"],
              ["all", "All time"],
            ] as const
          ).map(([value, label]) => (
            <button
              key={value}
              type="button"
              onClick={() => setPeriod(value)}
              className={cn(
                "rounded-full px-2.5 py-1 text-[10px] font-semibold transition-colors",
                period === value
                  ? "bg-paper text-deep shadow-sm"
                  : "text-muted hover:text-deep",
              )}
              aria-pressed={period === value}
            >
              {label}
            </button>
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
                      <span className="ml-1 text-[9px] font-medium text-teal">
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
                  <span className="shrink-0 text-[9px] text-muted">
                    {count} {count === 1 ? "job" : "jobs"}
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
    </Card>
  );
}

export function FairShareSummary({
  members,
  tasks,
  rooms,
  currentMember,
}: {
  members: HouseholdMember[];
  tasks: Task[];
  rooms: Room[];
  currentMember: HouseholdMember;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [rebalanceMessage, setRebalanceMessage] = useState<string | null>(null);
  const weekStart = useMemo(() => startOfWeek(), []);
  const stats = useMemo(
    () => computeMemberStats(members, tasks, weekStart),
    [members, tasks, weekStart],
  );
  const balance = balanceScore(stats);
  const doneThisWeek = tasks.filter((task) =>
    isCompletedThisWeek(task, weekStart),
  );
  const points = doneThisWeek.reduce((sum, task) => sum + task.points, 0);

  // Rebalancing is a grown-ups-only conversation: children keep their own
  // chores and are never moved into the fairness shuffle.
  const adults = stats
    .filter((entry) => entry.member.role !== "child")
    .sort(
      (a, b) =>
        b.completedPoints - a.completedPoints ||
        b.completedCount - a.completedCount,
    );
  const contribution = (entry: (typeof adults)[number]) =>
    entry.completedPoints + entry.openLoad;
  const busiest = [...adults].sort(
    (a, b) => contribution(b) - contribution(a),
  )[0];
  const quietest = [...adults].sort(
    (a, b) => contribution(a) - contribution(b),
  )[0];
  const spread =
    busiest && quietest
      ? contribution(busiest) - contribution(quietest)
      : 0;
  const rebalanceTask =
    busiest && quietest && busiest.member.id !== quietest.member.id
      ? tasks.find(
          (task) =>
            task.status !== "done" &&
            task.assignees.length === 1 &&
            task.assignees[0].id === busiest.member.id,
        )
      : undefined;
  const showRebalance =
    Boolean(rebalanceTask) &&
    (busiest?.completedPoints ?? 0) > 0 &&
    spread >= Math.max(10, contribution(busiest) * 0.25);

  const rebalance = () => {
    if (!rebalanceTask || !quietest) return;
    setRebalanceMessage(null);
    startTransition(async () => {
      const result = await reassignTaskAction(
        rebalanceTask.id,
        quietest.member.id,
      );
      if (result?.error) {
        setRebalanceMessage(result.error);
        return;
      }
      setRebalanceMessage(result?.success ?? null);
      router.refresh();
    });
  };

  const attentionRooms = rooms
    .map((room) => ({
      room,
      heat: roomHeat(tasks.filter((task) => task.room_id === room.id)),
    }))
    .filter(({ heat }) => heat.score > 0)
    .sort((a, b) => b.heat.score - a.heat.score)
    .slice(0, 2);

  return (
    <Card className="p-4">
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-display text-lg font-medium tracking-[-0.02em] text-deep">
          Fair share
        </h2>
        <Link
          href="/app/insights"
          className="inline-flex items-center gap-1 text-[10px] font-semibold text-teal hover:underline"
        >
          Full report
          <ArrowUpRight className="h-3 w-3" />
        </Link>
      </div>

      <div className="mt-3 grid grid-cols-3 gap-2 text-center">
        <div className="rounded-xl bg-wash px-2 py-2">
          <p className="text-[10px] uppercase tracking-wide text-muted">Points</p>
          <p className="font-display text-lg font-medium text-deep">
            {formatPoints(points)}
          </p>
        </div>
        <div className="rounded-xl bg-wash px-2 py-2">
          <p className="text-[10px] uppercase tracking-wide text-muted">Jobs</p>
          <p className="font-display text-lg font-medium text-deep">
            {doneThisWeek.length}
          </p>
        </div>
        <div className="rounded-xl bg-wash px-2 py-2">
          <p className="text-[10px] uppercase tracking-wide text-muted">Balance</p>
          <p className="font-display text-lg font-medium text-deep">
            {balance}%
          </p>
        </div>
      </div>

      <div className="mt-2.5">
        <ProgressBar
          value={balance}
          className="h-1.5"
          label="Fair share balance"
        />
        <p className="mt-1.5 text-[9.5px] leading-4 text-muted">
          Balance compares completed points and open load across the adults.
        </p>
      </div>

      <div className="mt-3 border-t border-line pt-2.5">
        <p className="text-[9.5px] font-semibold uppercase tracking-[0.14em] text-muted">
          Who did what this week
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
                <span className="shrink-0 text-[9.5px] text-muted">
                  {entry.completedCount}{" "}
                  {entry.completedCount === 1 ? "job" : "jobs"}
                </span>
              </li>
            ))}
          </ul>
        )}

        {showRebalance && rebalanceTask && quietest && busiest && (
          <div className="mt-2.5 rounded-xl border border-[#e4d3ae] bg-[#f6f0e3] p-2.5 text-[10.5px] leading-4 text-[#7c6744]">
            <p className="flex items-start gap-1.5">
              <Scale className="mt-0.5 h-3 w-3 shrink-0" />
              <span>
                <strong className="font-semibold">
                  {firstName(busiest.member.display_name)}
                </strong>{" "}
                is carrying more this week. Move{" "}
                <strong className="font-semibold">{rebalanceTask.title}</strong>{" "}
                to{" "}
                <strong className="font-semibold">
                  {firstName(quietest.member.display_name)}
                </strong>
                ?
              </span>
            </p>
            <button
              type="button"
              onClick={rebalance}
              disabled={pending}
              className="mt-2 inline-flex items-center gap-1.5 rounded-lg bg-[#7c6744] px-2.5 py-1 text-[10px] font-semibold text-white transition-opacity disabled:opacity-50"
            >
              {pending ? (
                <Loader2 className="h-3 w-3 animate-spin" />
              ) : (
                <Scale className="h-3 w-3" />
              )}
              Rebalance
            </button>
          </div>
        )}

        {rebalanceMessage && (
          <p className="mt-2 text-[10px] font-medium text-teal">
            {rebalanceMessage}
          </p>
        )}
      </div>

      {attentionRooms.length > 0 && (
        <div className="mt-3 border-t border-line pt-2.5">
          <p className="text-[9.5px] font-semibold uppercase tracking-[0.14em] text-muted">
            Needs attention
          </p>
          <ul className="mt-1.5 space-y-1.5">
            {attentionRooms.map(({ room, heat }) => (
              <li key={room.id} className="flex items-center gap-2">
                <span className="text-sm" aria-hidden="true">
                  {room.emoji}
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
    </Card>
  );
}
