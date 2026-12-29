import { Suspense } from "react";
import { Flame, Users } from "lucide-react";
import { FairnessCheckinCard } from "@/components/fairness-checkin";
import { AssignedWorkloadCard } from "@/components/assigned-workload-card";
import { MonthlyReportCard } from "@/components/monthly-report-card";
import {
  InsightMetrics,
  type InsightBreakdownGroup,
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
import { getViewerTimeZone } from "@/lib/request-time-zone";
import {
  addDateKeyDays,
  startOfTodayInTimeZone,
  startOfWeekInTimeZone,
  weekStartKeyInTimeZone,
} from "@/lib/time-zone";
import {
  fairnessSchemaReady,
  getFairnessCheckins,
  getHouseholdCompletions,
  getHouseholdMemberPoints,
  getHouseholdRooms,
  getHouseholdTasks,
  getHouseholdWorkloadTasks,
} from "@/lib/data";
import {
  addDays,
  agreedSplitFor,
  buildPulse,
  completionSeries,
  computeMemberStats,
  expectedDueDateKey,
  firstName,
  formatDate,
  formatDateTime,
  formatPoints,
  isCompletedThisWeek,
  pointShare,
  roomHeat,
  taskHeat,
} from "@/lib/utils";
import {
  buildMonthlyReport,
  resolveMonthRange,
  weeksRangeForMonth,
} from "@/lib/period-report";
import type { HouseholdMember, MemberStats, Task } from "@/lib/types";
import { AppEmoji } from "@/components/app-emoji";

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

export default async function InsightsPage({
  searchParams,
}: {
  searchParams: Promise<{ month?: string; week?: string }>;
}) {
  const query = await searchParams;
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
      <Suspense fallback={<InsightsLoading />}>
        <InsightsContent
          monthParam={query.month}
          weekParam={query.week}
        />
      </Suspense>
    </div>
  );
}

function InsightsLoading() {
  return (
    <div role="status" aria-live="polite" className="animate-pulse" aria-hidden="true">
      <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-3">
        {Array.from({ length: 3 }).map((_, index) => (
          <div key={index} className="h-28 rounded-[22px] border border-line bg-paper shadow-soft" />
        ))}
      </div>
      <div className="mt-5 grid gap-5 lg:grid-cols-[1.25fr_0.75fr]">
        <div className="h-64 rounded-[22px] border border-line bg-paper shadow-soft" />
        <div className="h-64 rounded-[22px] border border-line bg-paper shadow-soft" />
      </div>
      <span className="sr-only">Loading insights…</span>
    </div>
  );
}

async function InsightsContent({
  monthParam,
  weekParam,
}: {
  monthParam?: string;
  weekParam?: string;
}) {
  const { supabase, household, member, members } = await requireHousehold();
  const timeZone = await getViewerTimeZone();
  const now = new Date();
  const weekStart = startOfWeekInTimeZone(now, timeZone);
  const weekStartKey = weekStartKeyInTimeZone(now, timeZone);
  const reportMonth = resolveMonthRange(monthParam, now, timeZone);
  const reportRange = weeksRangeForMonth(
    reportMonth.year,
    reportMonth.monthIndex,
    timeZone,
  );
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
  // Only the last seven days of completed jobs are needed for the chart,
  // week metrics and tiles. All-time totals come from one aggregate RPC.
  const seriesStart = addDays(
    startOfTodayInTimeZone(now, timeZone),
    -6,
  );
  const [
    tasks,
    rooms,
    fairnessState,
    memberPointTotals,
    reportCompletions,
    workloadTasks,
  ] = await Promise.all([
    getHouseholdTasks(supabase, household.id, {
      doneSince: seriesStart.toISOString(),
    }),
    getHouseholdRooms(supabase, household.id),
    fairnessLookup,
    getHouseholdMemberPoints(supabase, household.id),
    getHouseholdCompletions(
      supabase,
      household.id,
      reportRange.start,
      reportRange.end,
    ),
    getHouseholdWorkloadTasks(supabase, household.id),
  ]);
  const fairnessReady = fairnessState.ready;
  const checkins = fairnessState.checkins;

  const fairnessEnabled = household.fairness_enabled ?? true;
  const stats = computeMemberStats(members, tasks, weekStart);
  const pulse = buildPulse(tasks, members, weekStart);
  const series = completionSeries(tasks, 7, now, timeZone);
  const sortedStats = [...stats].sort(
    (a, b) => b.completedPoints - a.completedPoints,
  );
  const maxCompleted = Math.max(
    ...stats.map((entry) => entry.completedPoints),
    1,
  );
  const maxDay = Math.max(...series.map((day) => day.points), 1);
  const lastSevenPoints = series.reduce((sum, day) => sum + day.points, 0);

  // Open workload for this week only: jobs due by Saturday or still owed from
  // earlier. Weeks run Sunday to Saturday.
  const weekEndKey = addDateKeyDays(weekStartKey, 6);
  const openTasksThisWeek = tasks.filter((task) => {
    if (task.status === "done") return false;
    const dueKey = expectedDueDateKey(task) ?? task.due_date;
    return Boolean(dueKey) && (dueKey as string) <= weekEndKey;
  });
  const weekOpenPoints = openTasksThisWeek.reduce(
    (sum, task) => sum + task.points,
    0,
  );
  const unassignedWeekOpenTasks = openTasksThisWeek.filter(
    (task) => task.assignees.length === 0,
  );
  const unassignedWeekOpenPoints = unassignedWeekOpenTasks.reduce(
    (sum, task) => sum + task.points,
    0,
  );
  const memberOpenThisWeek = (memberId: string) =>
    openTasksThisWeek.filter((task) =>
      task.assignees.some((assignee) => assignee.id === memberId),
    );
  const memberOpenLoadThisWeek = (memberId: string) =>
    memberOpenThisWeek(memberId).reduce(
      (sum, task) => sum + pointShare(task),
      0,
    );
  const maxWeekOpenLoad = Math.max(
    ...stats.map((entry) => memberOpenLoadThisWeek(entry.member.id)),
    1,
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
  const monthlyReport = buildMonthlyReport({
    month: reportMonth,
    completions: reportCompletions,
    adults,
    agreedSplit,
    selectedWeekKey: weekParam ?? null,
    now,
    timeZone,
  });
  const allTimePointsByAdult = new Map<string, number>(
    adults.map((adult) => [
      adult.id,
      memberPointTotals.get(adult.id)?.points ?? 0,
    ]),
  );
  const totalAllTimeAdultPoints = [...allTimePointsByAdult.values()].reduce(
    (sum, points) => sum + points,
    0,
  );
  const allTimePct = (memberId: string) =>
    totalAllTimeAdultPoints > 0
      ? Math.round(
          ((allTimePointsByAdult.get(memberId) ?? 0) /
            totalAllTimeAdultPoints) *
            100,
        )
      : null;
  const weekPct = (memberId: string) =>
    totalAdultPoints > 0
      ? Math.round(
          (((stats.find((entry) => entry.member.id === memberId)
            ?.completedPoints ?? 0) /
            totalAdultPoints) *
            100),
        )
      : null;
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
  const rankedOpenTasks = [...openTasksThisWeek].sort(
    (a, b) => taskHeat(b).score - taskHeat(a).score,
  );
  const areaLabelFor = (task: Task) =>
    task.room ? task.room.name : "Whole house";
  const taskHref = (task: Task) =>
    task.room_id ? `/app/areas/${task.room_id}` : "/app/areas/whole-house";
  const completedTaskItem = (task: Task): InsightBreakdownItem => ({
    id: `done-${task.id}`,
    label: task.title,
    meta: `${areaLabelFor(task)}${
      task.completed_at
        ? ` · ${formatDateTime(task.completed_at, timeZone)}`
        : ""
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
  const completedGroupsByArea = (
    memberId: string,
  ): InsightBreakdownGroup[] => {
    const groups = new Map<
      string,
      { id: string; label: string; tasks: Task[] }
    >();
    for (const task of completedByMember(memberId)) {
      const key = task.room_id ?? "whole-house";
      const label = areaLabelFor(task);
      const group = groups.get(key) ?? { id: key, label, tasks: [] };
      group.tasks.push(task);
      groups.set(key, group);
    }
    return [...groups.values()]
      .sort((a, b) => a.label.localeCompare(b.label))
      .map((group) => ({
        id: `${memberId}-${group.id}`,
        label: group.label,
        items: group.tasks.map(completedTaskItem),
      }));
  };
  const openForMember = (memberId: string) =>
    rankedOpenTasks.filter((task) =>
      task.assignees.some((assignee) => assignee.id === memberId),
    );
  const unassignedRankedOpen = rankedOpenTasks.filter(
    (task) => task.assignees.length === 0,
  );
  const agreedOverallText = agreedSplit
    ? adults
        .map((adult) => String(agreedSplit.get(adult.id) ?? 0))
        .join("/")
    : "Not set";
  const weekOverallText =
    totalAdultPoints > 0
      ? adults.map((adult) => String(weekPct(adult.id) ?? 0)).join("/")
      : "No points yet";

  const metricTiles: InsightMetric[] = [
    {
      id: "finished",
      label: "Finished this week",
      value: String(pulse.doneThisWeek),
      detail: `${openTasksThisWeek.length} open this week`,
      breakdownTitle: "Finished this week",
      breakdownDescription:
        "Every task completed this week, grouped by who finished it and then by area.",
      rows:
        pulse.doneThisWeek === 0
          ? []
          : finishedStats
              .filter((entry) => entry.completedCount > 0)
              .map((entry) => ({
                id: entry.member.id,
                label: memberName(entry.member),
                value: `${entry.completedCount} ${entry.completedCount === 1 ? "task" : "tasks"}`,
                detail: `${formatPoints(entry.completedPoints)} pts credited`,
                percent: (entry.completedCount / pulse.doneThisWeek) * 100,
                groups: completedGroupsByArea(entry.member.id),
              })),
      emptyMessage: "No tasks finished this week yet. Finished tasks will appear here grouped by person and area.",
      note: `${openTasksThisWeek.length} ${
        openTasksThisWeek.length === 1 ? "task is" : "tasks are"
      } open this week, ${unassignedWeekOpenTasks.length} unassigned. ${nextDueText}`,
    },
    {
      id: "open",
      label: "Open tasks",
      value: String(openTasksThisWeek.length),
      detail: `${formatPoints(weekOpenPoints)} pts this week`,
      breakdownTitle: "Open tasks this week",
      breakdownDescription:
        "Open tasks due this week or still owed from earlier, grouped by who is assigned and what is waiting for someone. Weeks run Sunday to Saturday.",
      rows:
        openTasksThisWeek.length === 0
          ? []
          : [
              ...stats
                .map((entry) => ({
                  entry,
                  items: openForMember(entry.member.id),
                  load: memberOpenLoadThisWeek(entry.member.id),
                }))
                .filter(({ items }) => items.length > 0)
                .sort(
                  (a, b) =>
                    b.load - a.load || b.items.length - a.items.length,
                )
                .map(({ entry, items, load }) => ({
                  id: entry.member.id,
                  label: memberName(entry.member),
                  value: `${formatPoints(load)} pts`,
                  detail: `${items.length} open ${
                    items.length === 1 ? "task" : "tasks"
                  } · shared points split evenly across assignees`,
                  percent:
                    weekOpenPoints > 0 ? (load / weekOpenPoints) * 100 : 0,
                  items: items.map(openTaskItem),
                })),
              ...(unassignedRankedOpen.length > 0
                ? [
                    {
                      id: "unassigned",
                      label: "Unassigned",
                      value: `${formatPoints(unassignedWeekOpenPoints)} pts`,
                      detail: `${unassignedRankedOpen.length} open ${
                        unassignedRankedOpen.length === 1 ? "task" : "tasks"
                      } waiting for someone`,
                      percent:
                        weekOpenPoints > 0
                          ? (unassignedWeekOpenPoints / weekOpenPoints) * 100
                          : 0,
                      items: unassignedRankedOpen.map(openTaskItem),
                    },
                  ]
                : []),
            ],
      emptyMessage: "No open tasks due this week. Open tasks will appear here by assignee with their points and status.",
      note: "This week runs Sunday to Saturday and includes tasks due this week or still owed from earlier. Shared points split evenly across assignees.",
    },
    {
      id: "split",
      label: "Split this week",
      value: weekOverallText,
      detail: `Agreed ${agreedSplit ? agreedOverallText : "not set"}`,
      breakdownTitle: "Split this week",
      breakdownDescription:
        "This week’s share of points compared with the agreed split.",
      rows:
        adults.length === 0
          ? []
          : adults.map((adult) => {
              const entry = stats.find((item) => item.member.id === adult.id);
              const agreed = agreedSplit
                ? (agreedSplit.get(adult.id) ?? 0)
                : null;
              const tracked = weekPct(adult.id);
              return {
                id: adult.id,
                label: memberName(adult),
                value: `This week ${
                  tracked !== null ? `${tracked}%` : "—"
                } · Agreed ${agreed !== null ? `${agreed}%` : "—"}`,
                detail: `${formatPoints(entry?.completedPoints ?? 0)} pts from ${
                  entry?.completedCount ?? 0
                } finished this week`,
                percent: tracked ?? 0,
                items: completedByMember(adult.id).map(completedTaskItem),
              };
            }),
      emptyMessage:
        "Add an adult to the household to compare the agreed split with this week. Once tasks are completed, this week’s share will appear here.",
      note: "The agreed split comes from Settings, or is estimated from assigned task points when none is saved. This week starts on Sunday.",
    },
  ];

  return (
    <div>
      {!fairnessEnabled ? (
        <>
          <AssignedWorkloadCard
            members={members}
            tasks={workloadTasks}
            currentMember={member}
          />
          <Card className="mt-5 p-5">
            <p className="text-[12px] font-semibold text-deep">Points and fairness are turned off</p>
            <p className="mt-1 text-[11px] leading-5 text-muted">
              This household is using Houseful to organize and share responsibilities without tracking points. You can turn fairness and points back on in Settings any time.
            </p>
          </Card>
        </>
      ) : (
        <>
          <InsightMetrics metrics={metricTiles} />

          <div className="mt-5">
            <AssignedWorkloadCard
              members={members}
              tasks={workloadTasks}
              currentMember={member}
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
                  No completed tasks yet this week. Once someone finishes a
                  task, its points and contributor will appear here.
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
                  Split all time
                </p>
                <h2 className="mt-1 font-display text-xl font-medium tracking-[-0.03em] text-deep">
                  All time vs agreed
                </h2>

                <div className="mt-4 space-y-3">
                  {adults.map((adult) => {
                    const tracked = allTimePct(adult.id);
                    const agreed = agreedSplit
                      ? (agreedSplit.get(adult.id) ?? 0)
                      : null;
                    const agreedWidth = Math.max(0, Math.min(100, agreed ?? 0));
                    const trackedWidth = Math.max(
                      0,
                      Math.min(100, tracked ?? 0),
                    );
                    const label =
                      adult.id === member.id
                        ? "You"
                        : adult.display_name;
                    return (
                      <div key={adult.id}>
                        <div className="flex items-center justify-between gap-2 text-[11px]">
                          <span className="font-medium text-deep">{label}</span>
                          <span className="text-[10px] text-muted">
                            {agreed !== null ? `Agreed ${agreed}%` : "Agreed —"} · {tracked !== null ? `All time ${tracked}%` : "All time —"}
                          </span>
                        </div>
                        <div
                          className="relative mt-1.5 h-3 w-full overflow-hidden rounded-full bg-wash"
                          role="img"
                          aria-label={`${label}: agreed target ${
                            agreed !== null ? `${agreed}%` : "not set"
                          }, all-time actual ${
                            tracked !== null ? `${tracked}%` : "not recorded"
                          }`}
                        >
                          {agreed !== null && (
                            <div
                              className="absolute left-0 top-1/2 h-1.5 -translate-y-1/2 rounded-full bg-deep/25"
                              style={{ width: `${agreedWidth}%` }}
                            />
                          )}
                          {tracked !== null && (
                            <div
                              className="absolute inset-y-0 left-0 rounded-full bg-teal"
                              style={{ width: `${trackedWidth}%` }}
                            />
                          )}
                          {agreed !== null &&
                            tracked !== null &&
                            trackedWidth > agreedWidth && (
                              <span
                                className="absolute inset-y-0 z-10 w-0.5 -translate-x-1/2 rounded-full bg-deep/50"
                                style={{ left: `${agreedWidth}%` }}
                                aria-hidden="true"
                              />
                            )}
                        </div>
                      </div>
                    );
                  })}
                </div>
                <p className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[10.5px] text-muted">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="inline-block h-1.5 w-4 rounded-full bg-deep/25" />
                    agreed target (thin)
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="inline-block h-3 w-4 rounded-full bg-teal" />
                    all time actual (thick)
                  </span>
                </p>

                {!agreedSplit && (
                  <p className="mt-3 rounded-xl bg-wash px-3 py-2.5 text-[10.5px] leading-4 text-muted">
                    No agreed split set yet, and no assigned responsibilities to estimate one from. Set shares in Settings or assign some tasks.
                  </p>
                )}
              </div>
            </Card>
          </div>

          <MonthlyReportCard
            report={monthlyReport}
            members={members}
            rooms={rooms}
            currentMemberId={member.id}
            timeZone={timeZone}
          />

          {fairnessReady && adults.length >= 2 && (
            <div className="mt-5">
              <FairnessCheckinCard
                adults={adults}
                currentMemberId={member.id}
                checkins={visibleCheckins}
                revealed={revealed}
                compact
              />
            </div>
          )}
        </>
      )}

      <Card className="mt-5 p-5">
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
            {formatPoints(lastSevenPoints)} pts
          </span>
        </div>

        <div className="mt-5 grid h-44 grid-cols-7 items-end gap-2">
          {series.map((day) => (
            <div
              key={day.key}
              className="group flex h-full flex-col items-center justify-end gap-1.5"
            >
              <span className="text-[11px] font-medium text-muted transition-colors group-hover:text-deep">
                {day.points}
              </span>
              <div className="flex h-28 w-full max-w-10 items-end">
                <div
                  className="w-full rounded-t-lg bg-seaglass/70 transition-colors group-hover:bg-teal"
                  style={{
                    height:
                      day.points > 0
                        ? `${Math.max(8, (day.points / maxDay) * 100)}%`
                        : "4px",
                  }}
                  title={`${day.points} points`}
                />
              </div>
              <span className="text-[11px] text-muted">{day.label}</span>
            </div>
          ))}
        </div>
      </Card>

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
                Priority rises as each area’s tasks wait past their rhythm. No manual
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
                        <AppEmoji
                          emoji={room.emoji}
                          fallback={room.name.trim().charAt(0).toUpperCase()}
                        />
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

      <Card className="mt-5 p-5">
        <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-teal">
          Open tasks this week
        </p>
        <p className="mt-1 text-[11px] text-muted">
          Open tasks due Sunday to Saturday or still owed from earlier, split by
          assignee.
        </p>
        <div className="mt-3 space-y-3">
          {stats
            .slice()
            .sort(
              (a, b) =>
                memberOpenLoadThisWeek(b.member.id) -
                memberOpenLoadThisWeek(a.member.id),
            )
            .map((entry) => {
              const load = memberOpenLoadThisWeek(entry.member.id);
              const count = memberOpenThisWeek(entry.member.id).length;
              return (
                <div key={entry.member.id}>
                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <span className="flex items-center gap-1.5 font-medium text-deep">
                      <Avatar member={entry.member} size="xs" />
                      {firstName(entry.member.display_name)}
                    </span>
                    <span className="text-[10px] text-muted">
                      {formatPoints(load)} pts
                    </span>
                  </div>
                  <ProgressBar
                    value={maxWeekOpenLoad ? (load / maxWeekOpenLoad) * 100 : 0}
                    className="mt-1.5 h-1.5"
                    barClassName="bg-[#d3a35d]"
                    label={`${firstName(entry.member.display_name)} open tasks`}
                  />
                  <p className="mt-1 text-[10.5px] text-muted">
                    {count} open {count === 1 ? "task" : "tasks"}
                  </p>
                </div>
              );
            })}
        </div>
      </Card>
    </div>
  );
}
