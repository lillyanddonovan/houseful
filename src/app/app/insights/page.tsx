import { Flame, Users } from "lucide-react";
import { FairnessCheckinCard } from "@/components/fairness-checkin";
import {
  InsightMetrics,
  type InsightBreakdownItem,
  type InsightMetric,
} from "@/components/insight-metrics";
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
  agreedSplitFor,
  buildPulse,
  categoryBreakdown,
  completionSeries,
  computeMemberStats,
  firstName,
  formatDate,
  formatDateTime,
  formatPoints,
  isCompletedThisWeek,
  roomHeat,
  startOfWeek,
  taskHeat,
} from "@/lib/utils";
import type { HouseholdMember, MemberStats, Task } from "@/lib/types";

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
  // Saved household shares (e.g. 60/40) win; only estimate from assigned
  // responsibility points when no agreed split has been saved.
  const agreedSplit = agreedSplitFor(members, tasks);
  const revealed =
    adults.length > 0 && adults.every((adult) => checkins.some((c) => c.member_id === adult.id));
  // Defense in depth: never expose others' responses until everyone has submitted.
  const visibleCheckins = revealed
    ? checkins
    : checkins.filter((c) => c.member_id === member.id);

  const memberName = (person: HouseholdMember) =>
    person.id === member.id ? "You" : person.display_name;
  const finishedStats = [...stats].sort(
    (a, b) =>
      b.completedCount - a.completedCount ||
      b.completedPoints - a.completedPoints,
  );
  const unassignedOpenTasks = tasks.filter(
    (task) => task.status !== "done" && task.assignees.length === 0,
  );
  const unassignedOpenPoints = unassignedOpenTasks.reduce(
    (sum, task) => sum + task.points,
    0,
  );
  const adultContributions = stats
    .filter((entry) => entry.member.role !== "child")
    .map((entry) => ({
      entry,
      contribution: entry.completedPoints + entry.openLoad,
    }))
    .sort(
      (a, b) =>
        b.contribution - a.contribution ||
        b.entry.completedPoints - a.entry.completedPoints,
    );
  const totalContribution = adultContributions.reduce(
    (sum, item) => sum + item.contribution,
    0,
  );
  const activeAdultContributors = adultContributions.filter(
    (item) => item.contribution > 0,
  ).length;
  const nextDue = pulse.nextDue;
  const nextDueText = nextDue
    ? `Next up: ${nextDue.title}${nextDue.due_date ? ` (${formatDate(nextDue.due_date)})` : ""}.`
    : "Nothing has a due date yet.";
  // Breakdown dialogs should show the actual jobs behind each number, not
  // just repeat the tile total. Completed jobs keep completion date and who
  // earned the credit; open jobs show their area and current status label.
  const completedThisWeekTasks = tasks
    .filter((task) => task.status === "done" && isCompletedThisWeek(task, weekStart))
    .sort((a, b) =>
      (b.completed_at ?? "").localeCompare(a.completed_at ?? ""),
    );
  const rankedOpenTasks = tasks
    .filter((task) => task.status !== "done")
    .sort((a, b) => taskHeat(b).score - taskHeat(a).score);
  const areaLabelFor = (task: Task) =>
    task.room ? `${task.room.emoji} ${task.room.name}` : "🏠 Whole house";
  const taskHref = (task: Task) =>
    task.room_id ? `/app/areas/${task.room_id}` : "/app/areas/whole-house";
  const completedTaskItem = (task: Task): InsightBreakdownItem => ({
    id: `done-${task.id}`,
    label: task.title,
    meta: `${areaLabelFor(task)}${
      task.completed_at ? ` · ${formatDateTime(task.completed_at)}` : ""
    }`,
    value: `${formatPoints(task.points)} pts`,
    href: taskHref(task),
  });
  const openTaskItem = (task: Task): InsightBreakdownItem => ({
    id: `open-${task.id}`,
    label: task.title,
    meta: `${areaLabelFor(task)} · ${taskHeat(task).label}${
      task.assignees.length > 1
        ? ` · split ${task.assignees.length} ways`
        : ""
    }`,
    value: `${formatPoints(task.points)} pts`,
    href: taskHref(task),
  });
  const completedByMember = (memberId: string) =>
    completedThisWeekTasks.filter((task) => task.completed_by === memberId);
  const openForMember = (memberId: string) =>
    rankedOpenTasks.filter((task) =>
      task.assignees.some((assignee) => assignee.id === memberId),
    );
  const unassignedRankedOpen = rankedOpenTasks.filter(
    (task) => task.assignees.length === 0,
  );

  const metricTiles: InsightMetric[] = [
    {
      id: "points",
      label: "Points this week",
      value: formatPoints(pulse.pointsThisWeek),
      detail: "credited for finished tasks",
      tone: "dark",
      breakdownTitle: "Points this week",
      breakdownDescription:
        "Who earned the points credited this week and exactly which jobs they finished.",
      rows:
        pulse.doneThisWeek === 0
          ? []
          : sortedStats
              .filter((entry) => entry.completedCount > 0)
              .map((entry) => ({
                id: entry.member.id,
                label: memberName(entry.member),
                value: `${formatPoints(entry.completedPoints)} pts`,
                detail: `${entry.completedCount} ${entry.completedCount === 1 ? "job" : "jobs"} finished this week`,
                percent:
                  pulse.pointsThisWeek > 0
                    ? (entry.completedPoints / pulse.pointsThisWeek) * 100
                    : 0,
                items: completedByMember(entry.member.id).map(
                  completedTaskItem,
                ),
              })),
      emptyMessage:
        "No jobs finished this week yet. When someone completes one, its points and who earned them appear here.",
      note: "Credit goes to the person who actually completed each job, not just its original assignee.",
    },
    {
      id: "finished",
      label: "Finished",
      value: String(pulse.doneThisWeek),
      detail: `${pulse.openTasks} still open`,
      breakdownTitle: "Finished this week",
      breakdownDescription:
        "Every job completed this week, grouped by who finished it.",
      rows:
        pulse.doneThisWeek === 0
          ? []
          : finishedStats
              .filter((entry) => entry.completedCount > 0)
              .map((entry) => ({
                id: entry.member.id,
                label: memberName(entry.member),
                value: `${entry.completedCount} ${entry.completedCount === 1 ? "job" : "jobs"}`,
                detail: `${formatPoints(entry.completedPoints)} pts credited`,
                percent: (entry.completedCount / pulse.doneThisWeek) * 100,
                items: completedByMember(entry.member.id).map(
                  completedTaskItem,
                ),
              })),
      emptyMessage: "No jobs finished this week yet.",
      note: `${pulse.openTasks} ${pulse.openTasks === 1 ? "responsibility is" : "responsibilities are"} still open, ${pulse.unassignedTasks} unassigned. ${nextDueText}`,
    },
    {
      id: "open",
      label: "Open load",
      value: formatPoints(pulse.openPoints),
      detail: "points waiting in tasks",
      breakdownTitle: "Open load",
      breakdownDescription:
        "The jobs still open, grouped by who is assigned and which jobs are waiting for someone.",
      rows:
        pulse.openTasks === 0
          ? []
          : [
              ...stats
                .slice()
                .filter((entry) => entry.openCount > 0)
                .sort(
                  (a, b) =>
                    b.openLoad - a.openLoad || b.openCount - a.openCount,
                )
                .map((entry) => {
                  const openItems = openForMember(entry.member.id);
                  return {
                    id: entry.member.id,
                    label: memberName(entry.member),
                    value: `${formatPoints(entry.openLoad)} pts`,
                    detail: `${entry.openCount} open ${entry.openCount === 1 ? "task" : "tasks"} · shared points split evenly across assignees`,
                    percent:
                      pulse.openPoints > 0
                        ? (entry.openLoad / pulse.openPoints) * 100
                        : 0,
                    items: openItems.map(openTaskItem),
                  };
                }),
              ...(unassignedRankedOpen.length > 0
                ? [
                    {
                      id: "unassigned",
                      label: "Unassigned",
                      value: `${formatPoints(unassignedOpenPoints)} pts`,
                      detail: `${unassignedRankedOpen.length} open ${unassignedRankedOpen.length === 1 ? "task" : "tasks"} waiting for someone`,
                      percent:
                        pulse.openPoints > 0
                          ? (unassignedOpenPoints / pulse.openPoints) * 100
                          : 0,
                      items: unassignedRankedOpen.map(openTaskItem),
                    },
                  ]
                : []),
            ],
      emptyMessage: "Nothing is open right now.",
      note: "Shared responsibility points are split evenly across everyone assigned. Unassigned work is shown separately.",
    },
    {
      id: "spread",
      label: "Spread this week",
      value: `${pulse.balanceScore}`,
      detail: "how evenly recorded load landed",
      breakdownTitle: "Spread this week",
      breakdownDescription:
        "What each adult finished this week and which open jobs they still carry.",
      rows: adultContributions.map(({ entry, contribution }) => ({
        id: entry.member.id,
        label: memberName(entry.member),
        value: `${formatPoints(contribution)} pts`,
        detail: `Completed ${formatPoints(entry.completedPoints)} pts · Open load ${formatPoints(entry.openLoad)} pts`,
        percent:
          totalContribution > 0
            ? (contribution / totalContribution) * 100
            : 0,
        items: [
          ...completedByMember(entry.member.id).map(completedTaskItem),
          ...openForMember(entry.member.id).map(openTaskItem),
        ],
      })),
      emptyMessage:
        "Add an adult to the household to see a spread breakdown.",
      note: `Spread compares each adult's completed points plus open assigned load on a 0–100 scale; higher is more even. Children are tracked in their own corners.${activeAdultContributors < 2 ? " A spread score becomes meaningful once at least two adults have recorded activity." : ""}`,
    },
  ];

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
          <InsightMetrics metrics={metricTiles} />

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
                    entry.member.role === "child"
                      ? null
                      : (agreedSplit?.get(entry.member.id) ?? null);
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
                  The agreed split comes from what your household saved in Settings, or is estimated from assigned responsibility points when no agreed split is saved. Tracked is what was recorded this week. A gap is a conversation starter, not a verdict.
                </p>

                <div className="mt-4 space-y-3">
                  {adults.map((adult) => {
                    const stat = stats.find((s) => s.member.id === adult.id);
                    const tracked = totalAdultPoints > 0 ? Math.round(((stat?.completedPoints ?? 0) / totalAdultPoints) * 100) : null;
                    const agreed = agreedSplit
                      ? (agreedSplit.get(adult.id) ?? 0)
                      : null;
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

                {!agreedSplit && (
                  <p className="mt-3 rounded-xl bg-wash px-3 py-2.5 text-[10.5px] leading-4 text-muted">
                    No agreed split set yet, and no assigned responsibilities to estimate one from. Set shares in Settings or assign some jobs.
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
                Areas worth a look
              </p>
              <h2 className="mt-1 font-display text-2xl font-medium tracking-[-0.03em] text-deep">
                Which spaces are first on the list?
              </h2>
              <p className="mt-1 text-[11px] text-muted">
                Priority rises as each area’s jobs wait past their rhythm. No manual
                priority, just time and cadence.
              </p>
            </div>
            <Badge className="shrink-0 bg-mist text-deep">
              <Flame className="h-3 w-3 text-clay" />
              {roomRows.filter((row) => row.heat.score >= 50).length} worth a look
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
                        label={`${room.name} status`}
                      />
                    </span>
                  </div>
                  <ProgressBar
                    value={heat.score}
                    className="mt-2.5 h-1.5"
                    barClassName={tone.bar}
                    label={`${room.name} status`}
                  />
                  <div className="mt-1.5 flex items-center justify-between gap-2 text-[10.5px] text-muted">
                    <span className="truncate">
                      {heat.hottest
                        ? `${heat.label}: ${heat.hottest.title}`
                        : heat.label}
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
