import {
  ArrowUpRight,
  CheckCheck,
  Flame,
  Scale,
  Sparkles,
  Star,
  TrendingUp,
  Users,
} from "lucide-react";
import {
  AttentionBar,
  Avatar,
  Badge,
  ButtonLink,
  Card,
  PageHeader,
  ProgressBar,
  attentionTone,
} from "@/components/ui";
import { requireHousehold } from "@/lib/auth";
import { getHouseholdRooms, getHouseholdTasks } from "@/lib/data";
import { CATEGORY_META } from "@/lib/constants";
import {
  buildPulse,
  categoryBreakdown,
  completionSeries,
  computeMemberStats,
  firstName,
  formatPoints,
  roomHeat,
  startOfWeek,
} from "@/lib/utils";
import type { MemberStats } from "@/lib/types";

function MetricCard({
  label,
  value,
  detail,
  icon,
  tone = "light",
}: {
  label: string;
  value: string;
  detail: string;
  icon: React.ReactNode;
  tone?: "light" | "dark";
}) {
  return (
    <div
      className={
        tone === "dark"
          ? "rounded-[22px] bg-deep p-4 text-white shadow-soft"
          : "rounded-[22px] border border-line bg-paper p-4 shadow-soft"
      }
    >
      <div className="flex items-center justify-between gap-2">
        <p
          className={
            tone === "dark"
              ? "text-[9px] font-semibold uppercase tracking-[0.16em] text-seaglass"
              : "text-[9px] font-semibold uppercase tracking-[0.16em] text-muted"
          }
        >
          {label}
        </p>
        <span
          className={
            tone === "dark"
              ? "text-seaglass"
              : "flex h-7 w-7 items-center justify-center rounded-lg bg-mist text-teal"
          }
        >
          {icon}
        </span>
      </div>
      <p className="mt-3 font-display text-3xl font-medium leading-none tracking-[-0.04em]">
        {value}
      </p>
      <p
        className={
          tone === "dark"
            ? "mt-1.5 text-[10px] text-white/80"
            : "mt-1.5 text-[10px] text-muted"
        }
      >
        {detail}
      </p>
    </div>
  );
}

function ContributionRow({
  entry,
  maxPoints,
  isYou,
}: {
  entry: MemberStats;
  maxPoints: number;
  isYou: boolean;
}) {
  return (
    <div className="flex items-center gap-3 py-2.5">
      <Avatar member={entry.member} size="md" />
      <div className="min-w-0 flex-1">
        <div className="flex items-baseline justify-between gap-2">
          <p className="truncate text-[12px] font-semibold text-deep">
            {isYou ? "You" : entry.member.display_name}
            {entry.member.role === "child" && (
              <span className="ml-1.5 text-[9px] font-medium text-muted">
                kid
              </span>
            )}
          </p>
          <p className="shrink-0 text-[11px] font-semibold text-deep">
            {formatPoints(entry.completedPoints)}{" "}
            <span className="font-normal text-muted">pts</span>
          </p>
        </div>
        <div className="mt-1.5 flex items-center gap-2">
          <ProgressBar
            value={maxPoints ? (entry.completedPoints / maxPoints) * 100 : 0}
            className="h-1.5 flex-1"
            barClassName={isYou ? "bg-deep" : "bg-teal"}
            label={`${firstName(entry.member.display_name)} completed points`}
          />
          <span className="w-16 shrink-0 text-right text-[9px] text-muted">
            {entry.completedCount} done
          </span>
        </div>
      </div>
    </div>
  );
}

export default async function InsightsPage() {
  const { supabase, household, member, members } = await requireHousehold();
  const [tasks, rooms] = await Promise.all([
    getHouseholdTasks(supabase, household.id),
    getHouseholdRooms(supabase, household.id),
  ]);
  const weekStart = startOfWeek();
  const stats = computeMemberStats(members, tasks, weekStart);
  const pulse = buildPulse(tasks, members, weekStart);
  const series = completionSeries(tasks);
  const categories = categoryBreakdown(tasks);
  const sortedStats = [...stats].sort(
    (a, b) => b.completedPoints - a.completedPoints,
  );
  const maxCompleted = Math.max(
    ...stats.map((entry) => entry.completedPoints),
    1,
  );
  const maxLoad = Math.max(...stats.map((entry) => entry.openLoad), 1);
  const maxDay = Math.max(...series.map((day) => day.points), 1);
  const categoryRows = [...categories.entries()]
    .map(([category, value]) => ({ category, ...value }))
    .sort((a, b) => b.points - a.points);
  const totalCategoryPoints = categoryRows.reduce(
    (sum, row) => sum + row.points,
    0,
  );
  const topPerson = sortedStats[0];
  const roomRows = rooms
    .map((room) => ({
      room,
      heat: roomHeat(tasks.filter((task) => task.room_id === room.id)),
    }))
    .sort((a, b) => b.heat.score - a.heat.score);

  return (
    <div>
      <PageHeader
        eyebrow="Fair share"
        title="The shape of your home."
        description="Not a scoreboard for winning. A clear look at who is carrying what, so the load can stay shared."
        action={
          <ButtonLink href="/app/areas" variant="secondary" size="sm">
            <Users className="h-3.5 w-3.5" />
            View the areas
          </ButtonLink>
        }
      />

      <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
        <MetricCard
          label="Points this week"
          value={formatPoints(pulse.pointsThisWeek)}
          detail="credited for finished tasks"
          icon={<Star className="h-4 w-4" />}
          tone="dark"
        />
        <MetricCard
          label="Finished"
          value={String(pulse.doneThisWeek)}
          detail={`${pulse.openTasks} still open`}
          icon={<CheckCheck className="h-4 w-4" />}
        />
        <MetricCard
          label="Open load"
          value={formatPoints(pulse.openPoints)}
          detail="points waiting in tasks"
          icon={<TrendingUp className="h-4 w-4" />}
        />
        <MetricCard
          label="Fair share"
          value={`${pulse.balanceScore}`}
          detail="100 is perfectly even"
          icon={<Scale className="h-4 w-4" />}
        />
      </div>

      <div className="mt-5 grid gap-5 lg:grid-cols-[1.25fr_0.75fr]">
        <Card className="p-5">
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-teal">
                Contribution this week
              </p>
              <h2 className="mt-1 font-display text-2xl font-medium tracking-[-0.03em] text-deep">
                Who moved the house forward?
              </h2>
              <p className="mt-1 text-[11px] text-muted">
                Credit goes to the person who actually completed the task.
              </p>
            </div>
            {pulse.pointsThisWeek > 0 && topPerson && (
              <Badge className="shrink-0 bg-[#f6f0e3] text-[#7c6744]">
                <Sparkles className="h-3 w-3" />
                {firstName(topPerson.member.display_name)} leading
              </Badge>
            )}
          </div>

          <div className="mt-4 divide-y divide-line/70">
            {sortedStats.map((entry) => (
              <ContributionRow
                key={entry.member.id}
                entry={entry}
                maxPoints={maxCompleted}
                isYou={entry.member.id === member.id}
              />
            ))}
          </div>

          {pulse.pointsThisWeek === 0 && (
            <p className="mt-2 rounded-xl bg-wash px-3.5 py-3 text-[11px] leading-5 text-muted">
              No completed tasks yet this week. As soon as someone marks one
              done, their contribution will appear here.
            </p>
          )}
        </Card>

        <Card className="relative overflow-hidden p-5">
          <div
            className="pointer-events-none absolute -right-12 -top-12 h-36 w-36 rounded-full bg-mist blur-2xl"
            aria-hidden="true"
          />
          <div className="relative">
            <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-teal">
              Fair share score
            </p>
            <div className="mt-4 flex items-center gap-4">
              <div
                className="flex h-24 w-24 shrink-0 items-center justify-center rounded-full"
                style={{
                  background: `conic-gradient(#628B8D ${pulse.balanceScore * 3.6}deg, #EAF0F0 0deg)`,
                }}
              >
                <div className="flex h-[76px] w-[76px] flex-col items-center justify-center rounded-full bg-paper">
                  <span className="font-display text-2xl font-medium text-deep">
                    {pulse.balanceScore}
                  </span>
                  <span className="text-[8px] uppercase tracking-[0.12em] text-muted">
                    balance
                  </span>
                </div>
              </div>
              <div>
                <p className="text-[12px] font-semibold text-deep">
                  {pulse.balanceScore >= 80
                    ? "The work is spread evenly."
                    : pulse.balanceScore >= 55
                      ? "A little uneven, but visible."
                      : "One person is carrying a lot."}
                </p>
                <p className="mt-1 text-[10.5px] leading-4 text-muted">
                  Based on the spread of completed points and current open load
                  across adults and admins.
                </p>
              </div>
            </div>

            <div className="mt-5 space-y-2.5">
              <div className="flex items-center justify-between text-[10px]">
                <span className="text-muted">Unassigned work</span>
                <span className="font-semibold text-deep">
                  {pulse.unassignedTasks} tasks
                </span>
              </div>
              <div className="flex items-center justify-between text-[10px]">
                <span className="text-muted">Open points</span>
                <span className="font-semibold text-deep">
                  {formatPoints(pulse.openPoints)}
                </span>
              </div>
              <div className="flex items-center justify-between text-[10px]">
                <span className="text-muted">People contributing</span>
                <span className="font-semibold text-deep">
                  {
                    stats.filter(
                      (entry) =>
                        entry.completedPoints > 0 || entry.openLoad > 0,
                    ).length
                  }{" "}
                  of {members.length}
                </span>
              </div>
            </div>
          </div>
        </Card>
      </div>

      <div className="mt-5 grid gap-5 lg:grid-cols-[1.25fr_0.75fr]">
        <Card className="p-5">
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-teal">
                The last seven days
              </p>
              <h2 className="mt-1 font-display text-2xl font-medium tracking-[-0.03em] text-deep">
                A week of small wins.
              </h2>
            </div>
            <span className="rounded-full bg-mist px-2.5 py-1 text-[10px] font-semibold text-muted">
              {formatPoints(pulse.pointsThisWeek)} pts
            </span>
          </div>

          <div className="mt-5 flex h-36 items-end gap-2">
            {series.map((day) => (
              <div
                key={day.key}
                className="group flex h-full flex-1 flex-col items-center justify-end gap-2"
              >
                <span className="text-[9px] font-semibold text-muted opacity-0 transition-opacity group-hover:opacity-100">
                  {day.points}
                </span>
                <div
                  className="w-full max-w-10 rounded-t-lg bg-seaglass/70 transition-colors group-hover:bg-teal"
                  style={{
                    height: `${Math.max(6, (day.points / maxDay) * 100)}%`,
                  }}
                  title={`${day.points} points`}
                />
                <span className="text-[9px] text-muted">{day.label}</span>
              </div>
            ))}
          </div>
        </Card>

        <Card className="p-5">
          <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-teal">
            Where the work sits
          </p>
          <h2 className="mt-1 font-display text-2xl font-medium tracking-[-0.03em] text-deep">
            The shape of the to-do list.
          </h2>
          <div className="mt-4 space-y-3">
            {categoryRows.length === 0 && (
              <p className="rounded-xl bg-wash px-3.5 py-3 text-[11px] text-muted">
                Add a few tasks to see how the work is distributed.
              </p>
            )}
            {categoryRows.slice(0, 5).map((row) => {
              const meta = CATEGORY_META[row.category];
              const share = totalCategoryPoints
                ? (row.points / totalCategoryPoints) * 100
                : 0;
              return (
                <div key={row.category}>
                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <span className="flex items-center gap-1.5 font-medium text-deep">
                      <span aria-hidden="true">{meta.emoji}</span>
                      {meta.label}
                    </span>
                    <span className="text-[10px] text-muted">
                      {row.open} open · {row.points} pts
                    </span>
                  </div>
                  <ProgressBar
                    value={share}
                    className="mt-1.5 h-1.5"
                    barClassName="bg-[#8fb2b1]"
                    label={`${meta.label} share of open jobs`}
                  />
                </div>
              );
            })}
          </div>
        </Card>
      </div>

      {roomRows.length > 0 && (
        <Card className="mt-5 p-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-teal">
                Areas needing attention
              </p>
              <h2 className="mt-1 font-display text-2xl font-medium tracking-[-0.03em] text-deep">
                Which spaces are asking for attention?
              </h2>
              <p className="mt-1 text-[11px] text-muted">
                Attention rises as each area’s jobs wait past their rhythm. No manual
                priority, just time and cadence.
              </p>
            </div>
            <Badge className="shrink-0 bg-mist text-deep">
              <Flame className="h-3 w-3 text-clay" />
              {roomRows.filter((row) => row.heat.score >= 50).length} need attention
            </Badge>
          </div>

          <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {roomRows.slice(0, 6).map(({ room, heat }) => {
              const tone = attentionTone(heat.score);
              return (
                <div key={room.id} className="rounded-2xl bg-wash/70 p-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex min-w-0 items-center gap-2">
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-paper text-sm">
                        {room.emoji}
                      </span>
                      <span className="truncate text-[11.5px] font-semibold text-deep">
                        {room.name}
                      </span>
                    </span>
                    <span className="inline-flex w-16 shrink-0 items-center">
                      <AttentionBar
                        score={heat.score}
                        className="w-full"
                        label={`${room.name} attention`}
                      />
                    </span>
                  </div>
                  <ProgressBar
                    value={heat.score}
                    className="mt-2.5 h-1.5"
                    barClassName={tone.bar}
                    label={`${room.name} attention`}
                  />
                  <div className="mt-1.5 flex items-center justify-between gap-2 text-[9.5px] text-muted">
                    <span className="truncate">
                      {heat.hottest
                        ? `Needs attention: ${heat.hottest.title}`
                        : "Nothing waiting"}
                    </span>
                    <span className="shrink-0">{heat.score}/100</span>
                  </div>
                </div>
              );
            })}
          </div>
        </Card>
      )}

      <div className="mt-5 grid gap-5 lg:grid-cols-[0.75fr_1.25fr]">
        <Card className="p-5">
          <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-teal">
            Current load
          </p>
          <div className="mt-3 space-y-3">
            {stats
              .slice()
              .sort((a, b) => b.openLoad - a.openLoad)
              .map((entry) => (
                <div key={entry.member.id}>
                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <span className="flex items-center gap-1.5 font-medium text-deep">
                      <Avatar member={entry.member} size="xs" />
                      {firstName(entry.member.display_name)}
                    </span>
                    <span className="text-[10px] text-muted">
                      {formatPoints(entry.openLoad)} pts
                    </span>
                  </div>
                  <ProgressBar
                    value={(entry.openLoad / maxLoad) * 100}
                    className="mt-1.5 h-1.5"
                    barClassName="bg-teal"
                    label={`${firstName(entry.member.display_name)} open workload`}
                  />
                </div>
              ))}
          </div>
        </Card>

        <Card className="border-0 bg-[#eaf0f0] p-5">
          <div className="flex items-start gap-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-paper text-teal">
              <Scale className="h-4 w-4" />
            </span>
            <div>
              <p className="font-display text-xl font-medium tracking-[-0.02em] text-deep">
                Points are a conversation starter.
              </p>
              <p className="mt-1.5 text-[11px] leading-5 text-muted">
                A task’s points go to whoever marks it complete. Shared tasks
                count evenly toward each assignee’s open load. Fair is whatever
                works for your household, so the aim is not a perfect score but
                a home where the work is easier to see, talk about, and share
                out.
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                <Badge className="bg-paper text-deep">
                  <Star className="h-3 w-3 fill-[#d3a35d] text-[#d3a35d]" />
                  Completed = credited
                </Badge>
                <Badge className="bg-paper text-deep">
                  <Users className="h-3 w-3" />
                  Shared = split load
                </Badge>
              </div>
            </div>
          </div>
        </Card>
      </div>

      <div className="mt-8 flex flex-col items-start justify-between gap-3 rounded-2xl bg-mist/60 px-4 py-3.5 text-[11px] text-muted sm:flex-row sm:items-center">
        <p>
          Want to rebalance? Head to the areas to reassign jobs.
        </p>
        <ButtonLink href="/app/areas" variant="ghost" size="sm">
          Rebalance in the areas
          <ArrowUpRight className="h-3.5 w-3.5" />
        </ButtonLink>
      </div>
    </div>
  );
}
