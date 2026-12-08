import { ArrowUpRight, Users } from "lucide-react";
import { TaskWorkspace } from "@/components/task-workspace";
import {
  Avatar,
  ButtonLink,
  Card,
  PageHeader,
  ProgressBar,
} from "@/components/ui";
import { requireHousehold } from "@/lib/auth";
import { getHouseholdRooms, getHouseholdTasks } from "@/lib/data";
import {
  computeMemberStats,
  firstName,
  formatPoints,
  startOfWeek,
} from "@/lib/utils";

export default async function HouseholdPage() {
  const { supabase, household, member, members, user } =
    await requireHousehold();
  const [tasks, rooms] = await Promise.all([
    getHouseholdTasks(supabase, household.id),
    getHouseholdRooms(supabase, household.id),
  ]);
  const stats = computeMemberStats(members, tasks, startOfWeek());
  const maxLoad = Math.max(...stats.map((entry) => entry.openLoad), 1);
  const unassigned = tasks.filter(
    (task) => task.status !== "done" && task.assignees.length === 0,
  );

  return (
    <div>
      <PageHeader
        eyebrow="The whole house"
        title="Every moving part, in one place."
        description="The full list, with ownership and points in the open. Nothing here belongs to one person by default."
        action={
          <ButtonLink href="/app/settings" variant="secondary" size="sm">
            <Users className="h-3.5 w-3.5" />
            Invite someone
          </ButtonLink>
        }
      />

      <Card className="mb-6 overflow-hidden p-4 sm:p-5">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-teal">
              Current load
            </p>
            <p className="mt-1 text-[12px] text-muted">
              Shared tasks count evenly toward everyone assigned to them.
            </p>
          </div>
          <div className="flex items-center gap-2 text-[10px] text-muted">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-teal" /> assigned load
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-seaglass" /> completed this week
            </span>
          </div>
        </div>

        <div className="mt-4 grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
          {stats.map((entry) => (
            <div
              key={entry.member.id}
              className="flex items-center gap-3 rounded-2xl bg-wash p-3"
            >
              <Avatar member={entry.member} size="md" />
              <div className="min-w-0 flex-1">
                <div className="flex items-baseline justify-between gap-2">
                  <p className="truncate text-[12px] font-semibold text-deep">
                    {firstName(entry.member.display_name)}
                  </p>
                  <span className="shrink-0 text-[10px] text-muted">
                    {formatPoints(entry.openLoad)} open
                  </span>
                </div>
                <div className="mt-1.5 flex items-center gap-2">
                  <ProgressBar
                    value={(entry.openLoad / maxLoad) * 100}
                    className="h-1.5 flex-1"
                    barClassName="bg-teal"
                  />
                  <span className="text-[9px] text-muted">
                    {entry.completedPoints} pts done
                  </span>
                </div>
              </div>
            </div>
          ))}
          {unassigned.length > 0 && (
            <div className="flex items-center gap-3 rounded-2xl border border-dashed border-seaglass bg-paper p-3">
              <span className="flex h-10 w-10 items-center justify-center rounded-full bg-[#f7eee8] text-[#b86b55]">
                ?
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-[12px] font-semibold text-deep">
                  Unassigned
                </p>
                <p className="text-[10px] text-muted">
                  {unassigned.length} task{unassigned.length === 1 ? "" : "s"} ·{" "}
                  {unassigned.reduce((sum, task) => sum + task.points, 0)} points
                </p>
              </div>
            </div>
          )}
        </div>
      </Card>

      <TaskWorkspace
        view="household"
        tasks={tasks}
        members={members}
        rooms={rooms}
        currentMember={member}
        household={household}
        userId={user.id}
      />

      <div className="mt-8 flex flex-col items-start justify-between gap-3 rounded-2xl bg-mist/60 px-4 py-3.5 text-[11px] text-muted sm:flex-row sm:items-center">
        <p>
          Want to see how the load is moving over time? Fair share lives in
          insights.
        </p>
        <ButtonLink href="/app/insights" variant="ghost" size="sm">
          Open insights
          <ArrowUpRight className="h-3.5 w-3.5" />
        </ButtonLink>
      </div>
    </div>
  );
}
