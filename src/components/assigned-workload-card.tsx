"use client";

import { useMemo } from "react";
import { Clock, Layers, Star } from "lucide-react";
import { Avatar, Card } from "@/components/ui";
import type { HouseholdMember } from "@/lib/types";
import {
  assignedWorkload,
  cn,
  effectiveDuration,
  formatMinutes,
  formatPoints,
  type AssignedWorkloadTask,
} from "@/lib/utils";

export function AssignedWorkloadCard({
  members,
  tasks,
  currentMember,
}: {
  members: HouseholdMember[];
  tasks: AssignedWorkloadTask[];
  currentMember: HouseholdMember;
}) {
  const workloads = useMemo(
    () => assignedWorkload(members, tasks),
    [members, tasks],
  );
  const unassigned = useMemo(() => {
    const open = tasks.filter(
      (task) => task.status !== "done" && task.assignees.length === 0,
    );
    return {
      cards: open.length,
      minutes: open.reduce((sum, task) => sum + effectiveDuration(task), 0),
      points: open.reduce((sum, task) => sum + task.points, 0),
    };
  }, [tasks]);

  return (
    <Card className="p-4 sm:p-5">
      <div className="flex items-start gap-2">
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-mist text-teal">
          <Layers className="h-4 w-4" />
        </span>
        <div>
          <h2 className="font-display text-xl font-medium tracking-[-0.02em] text-deep">
            Who has what
          </h2>
          <p className="mt-0.5 text-[11px] leading-5 text-muted">
            Cards assigned to each person. Open shows what is left; Total
            includes finished cards too. Shared cards split minutes and points
            evenly.
          </p>
        </div>
      </div>

      <ul className="mt-3 grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
        {workloads.map(
          ({
            member,
            cards,
            minutes,
            points,
            totalCards,
            totalMinutes,
            totalPoints,
          }) => {
            const mine = member.id === currentMember.id;
            return (
              <li
                key={member.id}
                className={cn(
                  "flex items-center gap-3 rounded-2xl border border-line bg-paper px-3 py-2.5",
                  mine && "border-seaglass bg-wash/70",
                )}
              >
                <Avatar member={member} size="sm" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[12px] font-semibold text-deep">
                    {member.display_name}
                    {mine && (
                      <span className="ml-1 text-[10px] font-medium text-teal">
                        you
                      </span>
                    )}
                  </p>
                  <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[10.5px] text-muted">
                    <span className="font-semibold uppercase tracking-[0.08em] text-deep">
                      Open
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Layers className="h-3 w-3" aria-hidden="true" />
                      {cards} {cards === 1 ? "card" : "cards"}
                    </span>
                    <span className="h-0.5 w-0.5 rounded-full bg-seaglass" />
                    <span className="inline-flex items-center gap-1">
                      <Clock className="h-3 w-3" aria-hidden="true" />
                      {formatMinutes(Math.round(minutes))}
                    </span>
                    <span className="h-0.5 w-0.5 rounded-full bg-seaglass" />
                    <span className="inline-flex items-center gap-1">
                      <Star
                        className="h-3 w-3 fill-[#d3a35d] text-[#d3a35d]"
                        aria-hidden="true"
                      />
                      {formatPoints(points)} pts
                    </span>
                  </p>
                  <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[10.5px] text-muted">
                    <span className="font-semibold uppercase tracking-[0.08em] text-deep">
                      Total
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Layers className="h-3 w-3" aria-hidden="true" />
                      {totalCards} {totalCards === 1 ? "card" : "cards"}
                    </span>
                    <span className="h-0.5 w-0.5 rounded-full bg-seaglass" />
                    <span className="inline-flex items-center gap-1">
                      <Clock className="h-3 w-3" aria-hidden="true" />
                      {formatMinutes(Math.round(totalMinutes))}
                    </span>
                    <span className="h-0.5 w-0.5 rounded-full bg-seaglass" />
                    <span className="inline-flex items-center gap-1">
                      <Star
                        className="h-3 w-3 fill-[#d3a35d] text-[#d3a35d]"
                        aria-hidden="true"
                      />
                      {formatPoints(totalPoints)} pts
                    </span>
                  </p>
                </div>
              </li>
            );
          },
        )}
      </ul>

      {unassigned.cards > 0 && (
        <p className="mt-3 rounded-xl bg-wash px-3 py-2 text-[10.5px] text-muted">
          Unassigned: {unassigned.cards}{" "}
          {unassigned.cards === 1 ? "card" : "cards"} ·{" "}
          {formatMinutes(Math.round(unassigned.minutes))} ·{" "}
          {formatPoints(unassigned.points)} pts
        </p>
      )}
    </Card>
  );
}
