import {
  ArrowRight,
  ArrowUpRight,
  CalendarClock,
  CircleDashed,
  Flame,
  Sparkles,
  Star,
  Users,
} from "lucide-react";
import { DailyShortlist } from "@/components/daily-shortlist";
import { TaskWorkspace } from "@/components/task-workspace";
import {
  ArrowLink,
  Avatar,
  AvatarStack,
  Badge,
  ButtonLink,
  Card,
  PageHeader,
  ProgressBar,
} from "@/components/ui";
import { getHouseholdRooms, getHouseholdTasks } from "@/lib/data";
import { requireHousehold } from "@/lib/auth";
import { HEAT_META } from "@/lib/constants";
import {
  buildPulse,
  cn,
  computeMemberStats,
  firstName,
  formatLongDate,
  formatPoints,
  greeting,
  isCompletedThisWeek,
  percent,
  roomHeat,
  startOfWeek,
} from "@/lib/utils";

export default async function HomePage() {
  const { supabase, household, member, members, user } =
    await requireHousehold();
  const [tasks, rooms] = await Promise.all([
    getHouseholdTasks(supabase, household.id),
    getHouseholdRooms(supabase, household.id),
  ]);
  const weekStart = startOfWeek();
  const stats = computeMemberStats(members, tasks, weekStart);
  const myStats =
    stats.find((entry) => entry.member.id === member.id) ??
    ({
      member,
      completedPoints: 0,
      completedCount: 0,
      openLoad: 0,
      openCount: 0,
      allTimePoints: 0,
    } as const);
  const pulse = buildPulse(tasks, members, weekStart);
  const weekPoints = tasks
    .filter((task) => isCompletedThisWeek(task, weekStart))
    .reduce((sum, task) => sum + task.points, 0);
  const share = percent(myStats.completedPoints, weekPoints);
  const kids = members.filter((person) => person.role === "child");
  const nextDue = pulse.nextDue;
  const roomTemps = rooms
    .map((room) => ({
      room,
      heat: roomHeat(tasks.filter((task) => task.room_id === room.id)),
    }))
    .sort((a, b) => b.heat.score - a.heat.score);

  return (
    <div>
      <PageHeader
        eyebrow={formatLongDate()}
        title={
          <>
            {greeting()}, {firstName(member.display_name)}.
          </>
        }
        description="Here is what is on your plate today, and how the whole house is moving together."
        action={
          <div className="flex items-center gap-2 rounded-2xl border border-line bg-paper px-3 py-2 shadow-soft">
            <AvatarStack members={members} size="xs" max={4} />
            <span className="text-[11px] font-medium text-muted">
              {members.length} at home
            </span>
          </div>
        }
      />

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_304px]">
        <div className="min-w-0">
          <DailyShortlist
            tasks={tasks}
            currentMember={member}
            household={household}
          />
          <div className="mt-6">
            <TaskWorkspace
              view="mine"
              tasks={tasks}
              members={members}
              rooms={rooms}
              currentMember={member}
              household={household}
              userId={user.id}
            />
          </div>
        </div>

        <aside className="space-y-4">
          <Card className="relative overflow-hidden border-0 bg-deep p-5 text-white shadow-lift">
            <div
              className="pointer-events-none absolute -right-10 -top-10 h-36 w-36 rounded-full bg-seaglass/20 blur-2xl"
              aria-hidden="true"
            />
            <div
              className="pointer-events-none absolute -bottom-16 -left-12 h-32 w-32 rounded-full bg-teal/30 blur-2xl"
              aria-hidden="true"
            />
            <div className="relative">
              <div className="flex items-center justify-between gap-3">
                <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-seaglass">
                  Your week
                </p>
                <span className="flex h-7 w-7 items-center justify-center rounded-full bg-white/10">
                  <Sparkles className="h-3.5 w-3.5 text-seaglass" />
                </span>
              </div>
              <p className="mt-3 font-display text-[42px] font-medium leading-none tracking-[-0.05em]">
                {formatPoints(myStats.completedPoints)}
                <span className="ml-1.5 text-[13px] font-sans font-medium text-white/55">
                  pts
                </span>
              </p>
              <p className="mt-1.5 text-[11px] text-white/65">
                {myStats.completedCount} {myStats.completedCount === 1 ? "task" : "tasks"} finished
                this week
              </p>
              <div className="mt-5">
                <ProgressBar
                  value={share}
                  className="bg-white/15"
                  barClassName="bg-seaglass"
                />
                <div className="mt-2 flex items-center justify-between gap-2 text-[10px] text-white/55">
                  <span>
                    {weekPoints > 0
                      ? `${share}% of the house’s points`
                      : "The week is still fresh"}
                  </span>
                  <span>{formatPoints(myStats.openLoad)} load now</span>
                </div>
              </div>
            </div>
          </Card>

          <Card className="p-5">
            <div className="flex items-center justify-between">
              <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-muted">
                The house right now
              </p>
              <Users className="h-4 w-4 text-teal" />
            </div>
            <div className="mt-4 grid grid-cols-2 gap-2">
              <div className="rounded-2xl bg-wash p-3">
                <p className="font-display text-2xl font-medium text-deep">
                  {pulse.openTasks}
                </p>
                <p className="mt-0.5 text-[10px] text-muted">open tasks</p>
              </div>
              <div className="rounded-2xl bg-wash p-3">
                <p className="font-display text-2xl font-medium text-deep">
                  {pulse.unassignedTasks}
                </p>
                <p className="mt-0.5 text-[10px] text-muted">unassigned</p>
              </div>
            </div>

            {nextDue ? (
              <div className="mt-4 rounded-2xl border border-line p-3">
                <div className="flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.14em] text-teal">
                  <CalendarClock className="h-3.5 w-3.5" />
                  Next up
                </div>
                <p className="mt-1.5 line-clamp-1 text-[12px] font-semibold text-deep">
                  {nextDue.title}
                </p>
                <div className="mt-1.5 flex items-center justify-between gap-2">
                  <span className="text-[10px] text-muted">
                    {nextDue.due_date
                      ? new Intl.DateTimeFormat("en-GB", {
                          weekday: "short",
                          day: "numeric",
                          month: "short",
                        }).format(new Date(`${nextDue.due_date}T12:00:00`))
                      : "No date"}
                  </span>
                  <AvatarStack members={nextDue.assignees} size="xs" max={3} />
                </div>
              </div>
            ) : (
              <div className="mt-4 flex items-center gap-2 rounded-2xl bg-[#e7f0ef] p-3 text-[11px] text-[#3f6668]">
                <Sparkles className="h-4 w-4" />
                Nothing else is waiting for a date.
              </div>
            )}

            <div className="mt-4 flex items-center justify-between">
              <span className="text-[10px] text-muted">
                Fair share score{" "}
                <strong className="font-semibold text-deep">
                  {pulse.balanceScore}
                </strong>
              </span>
              <ArrowLink href="/app/insights">See insights</ArrowLink>
            </div>
          </Card>

          <Card className="p-5">
            <div className="flex items-center justify-between">
              <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-muted">
                Room temperature
              </p>
              <Flame className="h-4 w-4 text-[#b86b55]" />
            </div>
            {roomTemps.length > 0 ? (
              <>
                <div className="mt-3 space-y-2">
                  {roomTemps.slice(0, 5).map(({ room, heat }) => {
                    const meta = HEAT_META[heat.tone];
                    return (
                      <div key={room.id} className="flex items-center gap-2.5">
                        <span
                          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-wash text-sm"
                          aria-hidden="true"
                        >
                          {room.emoji}
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className="truncate text-[11.5px] font-medium text-deep">
                              {room.name}
                            </span>
                            <Badge className={cn("text-[9px]", meta.badge)}>
                              {heat.label}
                            </Badge>
                          </div>
                          <div className="mt-1 h-1 overflow-hidden rounded-full bg-wash">
                            <div
                              className={cn("h-full rounded-full", meta.bar)}
                              style={{ width: `${Math.max(4, heat.score)}%` }}
                            />
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
                <div className="mt-4 flex items-center justify-between">
                  <span className="text-[10px] text-muted">
                    Rising with time, not a typed priority.
                  </span>
                  <ArrowLink href="/app/rooms">Rooms</ArrowLink>
                </div>
              </>
            ) : (
              <div className="mt-3 rounded-2xl bg-wash p-3">
                <p className="text-[11px] leading-4 text-muted">
                  Map the rooms to watch each space warm up on its own rhythm.
                </p>
                <ButtonLink
                  href="/app/setup"
                  variant="soft"
                  size="sm"
                  className="mt-2.5 w-full"
                >
                  Set up rooms
                  <ArrowRight className="h-3.5 w-3.5" />
                </ButtonLink>
              </div>
            )}
          </Card>

          {pulse.unassignedTasks > 0 && (
            <Card className="border-[#d8e4e3] bg-[#eef4f3] p-4">
              <div className="flex items-start gap-3">
                <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-paper text-teal">
                  <CircleDashed className="h-4 w-4" />
                </span>
                <div>
                  <p className="text-[12px] font-semibold text-deep">
                    {pulse.unassignedTasks} task
                    {pulse.unassignedTasks === 1 ? "" : "s"} without an owner
                  </p>
                  <p className="mt-1 text-[10.5px] leading-4 text-muted">
                    Give them a name so they do not become someone’s invisible
                    work.
                  </p>
                </div>
              </div>
            </Card>
          )}

          <Card className="p-5">
            <div className="flex items-center justify-between">
              <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-muted">
                Kids’ corner
              </p>
              <Star className="h-4 w-4 fill-[#d3a35d] text-[#d3a35d]" />
            </div>
            {kids.length > 0 ? (
              <>
                <div className="mt-4 flex items-center gap-2">
                  {kids.map((kid) => (
                    <Avatar key={kid.id} member={kid} size="md" />
                  ))}
                  <div>
                    <p className="text-[12px] font-semibold text-deep">
                      {kids.map((kid) => firstName(kid.display_name)).join(" & ")}
                    </p>
                    <p className="text-[10px] text-muted">chore stars waiting</p>
                  </div>
                </div>
                <ButtonLink
                  href="/app/kids"
                  variant="soft"
                  size="sm"
                  className="mt-4 w-full"
                >
                  Open kids’ corner
                  <ArrowUpRight className="h-3.5 w-3.5" />
                </ButtonLink>
              </>
            ) : (
              <>
                <p className="mt-3 text-[11px] leading-5 text-muted">
                  Add a child profile to give little helpers their own playful
                  chore screen and star points.
                </p>
                <ButtonLink
                  href="/app/settings"
                  variant="soft"
                  size="sm"
                  className="mt-4 w-full"
                >
                  Add a kid profile
                  <ArrowRight className="h-3.5 w-3.5" />
                </ButtonLink>
              </>
            )}
          </Card>
        </aside>
      </div>
    </div>
  );
}
