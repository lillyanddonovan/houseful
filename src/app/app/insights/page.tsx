import {
  CheckCheck,
  Flame,
  Scale,
  Sparkles,
  Star,
  TrendingUp,
  Users,
} from "lucide-react";
import { FairnessCheckinCard } from "@/components/fairness-checkin";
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
import {
  fairnessSchemaReady,
  getFairnessCheckins,
  getHouseholdRooms,
  getHouseholdTasks,
} from "@/lib/data";
import { CATEGORY_META } from "@/lib/constants";
import {
  assignedPointsSplit,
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
              ? "text-[10.5px] font-semibold uppercase tracking-[0.16em] text-seaglass"
              : "text-[10.5px] font-semibold uppercase tracking-[0.16em] text-muted"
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
  agreed,
  trackedPct,
}: {
  entry: MemberStats;
  maxPoints: number;
  isYou: boolean;
  agreed: number | null;
  trackedPct: number | null;
}) {
  return (
    <div className="flex items-center gap-3 py-2.5">
      <Avatar member={entry.member} size="md" />
      <div className="min-w-0 flex-1">
        <div className="flex items-baseline justify-between gap-2">
          <p className="truncate text-[12px] font-semibold text-deep">
            {isYou ? "You" : entry.member.display_name}
            {entry.member.role === "child" && (
              <span className="ml-1.5 text-[10.5px] font-medium text-muted">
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
          <span className="w-16 shrink-0 text-right text-[10.5px] text-muted">
            {entry.completedCount} done
          </span>
        </div>
        {(agreed !== null || trackedPct !== null) && (
          <p className="mt-1 text-[10.5px] text-muted">
            {trackedPct !== null ? `Tracked ${trackedPct}%` : "Tracked —"}
            {agreed !== null ? ` · Agreed ${agreed}%` : " · Agreed not set"}
          </p>
        )}
      </div>
    </div>
  );
}

export const metadata = { title: "Insights" };

export default async function InsightsPage() {
  const { supabase, household, member, members } = await requireHousehold();
  const weekStart = startOfWeek();
  // "current" = one-time check-in (redoable), not a weekly prompt.
  const periodKey = "current";
  const fairnessLookup = fairnessSchemaReady(supabase, household.id).then(
    async (ready) => ({
      ready,
      checkins: ready
        ? await getFairnessCheckins(supabase, household.id, periodKey)
        : [],
    }),
  );
  const [tasks, rooms, fairnessState] = await Promise.all([
    getHouseholdTasks(supabase, household.id, { includeAllDone: true }),
    getHouseholdRooms(supabase, household.id),
    fairnessLookup,
  ]);
  const fairnessReady = fairnessState.ready;
  const checkins = fairnessState.checkins;

  const fairnessEnabled = household.fairness_enabled ?? true;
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
  const tasksByRoom = new Map<string, typeof tasks>();
  for (const task of tasks) {
    if (!task.room_id) continue;
    const list = tasksByRoom.get(task.room_id);
    if (list) list.push(task);
    else tasksByRoom.set(task.room_id, [task]);
  }
  const roomRows = rooms
    .map((room) => ({
      room,
      heat: roomHeat(tasksByRoom.get(room.id) ?? []),
    }))
    .sort((a, b) => b.heat.score - a.heat.score);

  const adults = members.filter((person) => person.role !== "child");
  const totalAdultPoints = stats
    .filter((s) => s.member.role !== "child")
    .reduce((sum, s) => sum + s.completedPoints, 0);
  // Agreed split is auto-calculated from assigned responsibility points (Phase 1).
  const autoAgreed = assignedPointsSplit(members, tasks);
  const hasAssignments = tasks.some(
    (task) =>
      task.status !== "done" &&
      (task.assignees ?? []).some((a) => adults.some((adult) => adult.id === a.id)),
  );
  const agreedSet = hasAssignments || adults.some((a) => typeof a.agreed_share_pct === "number");
  const agreedTotal = 100;
  const revealed =
    adults.length > 0 && adults.every((adult) => checkins.some((c) => c.member_id === adult.id));
  // Defense in depth: never expose others' responses until everyone has submitted.
  const visibleCheckins = revealed
    ? checkins
    : checkins.filter((c) => c.member_id === member.id);

  return (
    <div>
      <PageHeader
        eyebrow="Household picture"
        title="The shape of your home."
        description="A calm look at what is getting done and how the load is landing, so your household can check in and adjust together."
        action={
          <ButtonLink href="/app/areas" variant="secondary" size="sm">
            <Users className="h-3.5 w-3.5" />
            View the areas
          </ButtonLink>
        }
      />

      {!fairnessEnabled ? (
        <Card className="p-5">
          <p className="text-[12px] font-semibold text-deep">Points and fairness are turned off</p>
          <p className="mt-1 text-[11px] leading-5 text-muted">
            This household is using Houseful to organize and share responsibilities without tracking points. You can turn fairness and points back on in Settings any time.
          </p>
        </Card>
      ) : (
        <>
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
              label="Spread this week"
              value={`${pulse.balanceScore}`}
              detail="how evenly recorded load landed"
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
                    How contributions landed this week
                  </h2>
                  <p className="mt-1 text-[11px] text-muted">
                    Credit goes to the person who actually completed the task. Use this as a shared reference, not a scorecard.
                  </p>
                </div>
              </div>

              <div className="mt-4 divide-y divide-line/70">
                {sortedStats.map((entry) => {
                  const trackedPct =
                    entry.member.role !== "child" && totalAdultPoints > 0
                      ? Math.round((entry.completedPoints / totalAdultPoints) * 100)
                      : null;
                  const agreed =
                    typeof entry.member.agreed_share_pct === "number"
                      ? entry.member.agreed_share_pct
                      : null;
                  return (
                    <ContributionRow
                      key={entry.member.id}
                      entry={entry}
                      maxPoints={maxCompleted}
                      isYou={entry.member.id === member.id}
                      agreed={entry.member.role === "child" ? null : agreed}
                      trackedPct={entry.member.role === "child" ? null : trackedPct}
                    />
                  );
                })}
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
                  Agreed vs tracked
                </p>
                <h2 className="mt-1 font-display text-xl font-medium tracking-[-0.03em] text-deep">
                  What you agreed, what happened
                </h2>
                <p className="mt-1 text-[11px] leading-5 text-muted">
                  The agreed split is calculated automatically from assigned responsibility points. Tracked is what was recorded this week. A gap is a conversation starter, not a verdict.
                </p>

                <div className="mt-4 space-y-3">
                  {adults.map((adult) => {
                    const stat = stats.find((s) => s.member.id === adult.id);
                    const tracked = totalAdultPoints > 0 ? Math.round(((stat?.completedPoints ?? 0) / totalAdultPoints) * 100) : null;
                    const agreed = hasAssignments
                      ? (autoAgreed.get(adult.id) ?? 0)
                      : (typeof adult.agreed_share_pct === "number" ? adult.agreed_share_pct : null);
                    return (
                      <div key={adult.id}>
                        <div className="flex items-center justify-between gap-2 text-[11px]">
                          <span className="font-medium text-deep">{adult.id === member.id ? "You" : adult.display_name}</span>
                          <span className="text-[10px] text-muted">
                            {agreed !== null ? `Agreed ${agreed}%` : "Agreed —"} · {tracked !== null ? `Tracked ${tracked}%` : "Tracked —"}
                          </span>
                        </div>
                        <div className="mt-1.5 flex gap-1">
                          <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-wash">
                            <div className="h-full rounded-full bg-deep/25" style={{ width: `${agreed ?? 0}%` }} />
                          </div>
                          <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-wash">
                            <div className="h-full rounded-full bg-teal" style={{ width: `${tracked ?? 0}%` }} />
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
                <p className="mt-2 text-[10.5px] text-muted">
                  <span className="inline-block h-2 w-2 rounded-full bg-deep/25 align-middle" /> agreed{" "}
                  <span className="ml-2 inline-block h-2 w-2 rounded-full bg-teal align-middle" /> tracked
                </p>

                {!agreedSet && (
                  <p className="mt-3 rounded-xl bg-wash px-3 py-2.5 text-[10.5px] leading-4 text-muted">
                    No assigned responsibilities yet. Once jobs are assigned, the agreed split will be calculated automatically.
                  </p>
                )}
              </div>
            </Card>
          </div>

          {fairnessReady && adults.length >= 2 && (
            <div className="mt-5">
              <FairnessCheckinCard
                adults={adults}
                currentMemberId={member.id}
                checkins={visibleCheckins}
                revealed={revealed}
                periodKey={periodKey}
              />
            </div>
          )}
        </>
      )}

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
                className="group flex flex-1 flex-col items-center gap-1.5"
              >
                <span className="text-[11px] font-medium text-muted transition-colors group-hover:text-deep">
                  {day.points}
                </span>
                <div
                  className="w-full max-w-10 rounded-t-lg bg-seaglass/70 transition-colors group-hover:bg-teal"
                  style={{
                    height: `${Math.max(6, (day.points / maxDay) * 100)}%`,
                  }}
                  title={`${day.points} points`}
                />
                <span className="text-[11px] text-muted">{day.label}</span>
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
                  <div className="mt-1.5 flex items-center justify-between gap-2 text-[10.5px] text-muted">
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
                    value={maxLoad ? (entry.openLoad / maxLoad) * 100 : 0}
                    className="mt-1.5 h-1.5"
                    barClassName="bg-[#d3a35d]"
                    label={`${firstName(entry.member.display_name)} open load`}
                  />
                  <p className="mt-1 text-[10.5px] text-muted">
                    {entry.openCount} open{" "}
                    {entry.openCount === 1 ? "task" : "tasks"}
                  </p>
                </div>
              ))}
          </div>
        </Card>

        <Card className="flex flex-col justify-between p-5">
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-teal">
              A gentle note
            </p>
            <h2 className="mt-1 font-display text-2xl font-medium tracking-[-0.03em] text-deep">
              A home is made of small, shared efforts.
            </h2>
            <p className="mt-2 text-[12px] leading-6 text-muted">
              This page is here to make the invisible work visible, not to keep
              score. If the load feels uneven, that’s useful information for a
              kind conversation and a small reshuffle.
            </p>
          </div>
          <div className="mt-5 flex flex-wrap gap-2">
            <ButtonLink href="/app/areas" variant="secondary" size="sm">
              See what needs doing
            </ButtonLink>
            <ButtonLink href="/app/settings" variant="soft" size="sm">
              Household settings
            </ButtonLink>
          </div>
        </Card>
      </div>
    </div>
  );
}
