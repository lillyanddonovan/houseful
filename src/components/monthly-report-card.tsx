import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Avatar, Card } from "@/components/ui";
import { monthKeyForDate } from "@/lib/period-report";
import type {
  MonthlyReport,
  PeriodMemberSummary,
  WeeklyReport,
} from "@/lib/period-report";
import type { CompletionRecord, HouseholdMember, Room } from "@/lib/types";
import {
  cn,
  firstName,
  formatDateTime,
  formatPoints,
} from "@/lib/utils";

function reportHref(monthKey: string, weekKey?: string | null) {
  const params = new URLSearchParams({ month: monthKey });
  if (weekKey) params.set("week", weekKey);
  return `/app/insights?${params.toString()}#monthly-report`;
}

function personName(
  member: HouseholdMember | undefined,
  currentMemberId: string,
  short = false,
) {
  if (!member) return "Someone";
  if (member.id === currentMemberId) return "You";
  return short ? firstName(member.display_name) : member.display_name;
}

function AgreementTrack({
  summary,
  label,
  compact = false,
}: {
  summary: PeriodMemberSummary;
  label: string;
  compact?: boolean;
}) {
  const agreed = summary.agreedPct;
  const actual = summary.actualPct;
  const agreedWidth = agreed !== null ? Math.max(0, Math.min(100, agreed)) : 0;
  const actualWidth = actual !== null ? Math.max(0, Math.min(100, actual)) : 0;

  return (
    <div
      className={cn(
        "relative w-full overflow-hidden rounded-full bg-wash",
        compact ? "h-2" : "h-3",
      )}
      role="img"
      aria-label={`${label}: agreed target ${
        agreed !== null ? `${agreed}%` : "not set"
      }, actual ${actual !== null ? `${actual}%` : "not recorded"}`}
    >
      {agreed !== null && (
        <div
          className={cn(
            "absolute left-0 top-1/2 -translate-y-1/2 rounded-full bg-deep/25",
            compact ? "h-1" : "h-1.5",
          )}
          style={{ width: `${agreedWidth}%` }}
        />
      )}
      {actual !== null && (
        <div
          className="absolute inset-y-0 left-0 rounded-full bg-teal"
          style={{ width: `${actualWidth}%` }}
        />
      )}
      {agreed !== null && actual !== null && actualWidth > agreedWidth && (
        <span
          className="absolute inset-y-0 z-10 w-0.5 -translate-x-1/2 rounded-full bg-deep/50"
          style={{ left: `${agreedWidth}%` }}
          aria-hidden="true"
        />
      )}
    </div>
  );
}

function CompactWeekAgreement({
  week,
  members,
  currentMemberId,
}: {
  week: WeeklyReport;
  members: HouseholdMember[];
  currentMemberId: string;
}) {
  if (week.members.length === 0) {
    return (
      <p className="text-[10.5px] text-muted">
        Add an adult to compare agreed and actual shares.
      </p>
    );
  }
  return (
    <div className="grid gap-2 sm:grid-cols-2">
      {week.members.map((summary) => {
        const member = members.find((item) => item.id === summary.memberId);
        const label = personName(member, currentMemberId, true);
        return (
          <div key={summary.memberId} className="min-w-0">
            <div className="flex items-baseline justify-between gap-2 text-[10.5px]">
              <span className="truncate font-semibold text-deep">{label}</span>
              <span className="shrink-0 text-muted">
                Actual{" "}
                {summary.actualPct !== null ? `${summary.actualPct}%` : "—"} ·
                Agreed{" "}
                {summary.agreedPct !== null ? `${summary.agreedPct}%` : "—"}
              </span>
            </div>
            <div className="mt-1">
              <AgreementTrack
                summary={summary}
                label={`${label} for ${week.week.label}`}
                compact
              />
            </div>
          </div>
        );
      })}
    </div>
  );
}

export function MonthlyReportCard({
  report,
  members,
  rooms,
  currentMemberId,
}: {
  report: MonthlyReport;
  members: HouseholdMember[];
  rooms: Room[];
  currentMemberId: string;
}) {
  const adults = report.members
    .map((summary) => members.find((member) => member.id === summary.memberId))
    .filter((member): member is HouseholdMember => Boolean(member));
  const roomById = new Map(rooms.map((room) => [room.id, room]));
  const memberById = new Map(members.map((member) => [member.id, member]));
  const selectedWeek = report.selectedWeek;

  const completionGroups = new Map<
    string,
    { id: string; label: string; records: CompletionRecord[] }
  >();
  for (const record of selectedWeek?.completions ?? []) {
    const key = record.completed_by ?? "unassigned";
    const member = record.completed_by
      ? memberById.get(record.completed_by)
      : undefined;
    const label = record.completed_by
      ? personName(member, currentMemberId)
      : "Unassigned";
    const group = completionGroups.get(key) ?? { id: key, label, records: [] };
    group.records.push(record);
    completionGroups.set(key, group);
  }
  const orderedCompletionGroups = [...completionGroups.values()].sort((a, b) => {
    const aIndex =
      a.id === "unassigned"
        ? members.length
        : members.findIndex((member) => member.id === a.id);
    const bIndex =
      b.id === "unassigned"
        ? members.length
        : members.findIndex((member) => member.id === b.id);
    return aIndex - bIndex;
  });

  return (
    <div id="monthly-report" className="mt-5 scroll-mt-6">
      <Card className="p-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-teal">
            Monthly report
          </p>
          <h2 className="mt-1 font-display text-2xl font-medium tracking-[-0.03em] text-deep">
            Agreed vs actual
          </h2>
          <p className="mt-1 max-w-2xl text-[11px] leading-5 text-muted">
            Calendar-month totals compared with your household’s agreed split.
            Pick a week below to drill into the jobs behind its numbers.
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          <Link
            href={reportHref(report.month.previousKey)}
            aria-label={`Previous month, ${report.month.previousKey}`}
            className="flex h-10 w-10 items-center justify-center rounded-xl border border-line bg-paper text-muted transition-colors hover:border-seaglass hover:bg-wash hover:text-deep focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal"
          >
            <ChevronLeft className="h-4 w-4" aria-hidden="true" />
          </Link>
          <p
            aria-live="polite"
            className="min-w-[7.5rem] text-center text-[12.5px] font-semibold text-deep"
          >
            {report.month.label}
          </p>
          {report.month.isCurrentMonth ? (
            <span
              aria-disabled="true"
              aria-label="Already viewing the current month"
              className="flex h-10 w-10 cursor-not-allowed items-center justify-center rounded-xl border border-line bg-wash text-muted/50"
            >
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
            </span>
          ) : (
            <Link
              href={reportHref(report.month.nextKey)}
              aria-label={`Next month, ${report.month.nextKey}`}
              className="flex h-10 w-10 items-center justify-center rounded-xl border border-line bg-paper text-muted transition-colors hover:border-seaglass hover:bg-wash hover:text-deep focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal"
            >
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          )}
        </div>
      </div>

      {!report.month.isCurrentMonth && (
        <div className="mt-2">
          <Link
            href={reportHref(monthKeyForDate())}
            className="text-[10.5px] font-semibold text-teal underline-offset-2 hover:underline"
          >
            Jump to this month
          </Link>
        </div>
      )}

      <div className="mt-4 rounded-2xl bg-wash/60 px-3.5 py-3">
        <p className="text-[11px] font-semibold text-deep">
          {report.tasks} {report.tasks === 1 ? "task" : "tasks"} ·{" "}
          {formatPoints(report.totalPoints)} pts this month
        </p>
        <p className="mt-0.5 text-[10.5px] text-muted">
          Actual shares use adult points only
          {report.totalAdultPoints > 0
            ? ` (${formatPoints(report.totalAdultPoints)} pts).`
            : "; none recorded yet this month."}
        </p>
      </div>

      {adults.length === 0 ? (
        <p className="mt-4 rounded-xl border border-dashed border-line px-4 py-4 text-[12px] leading-5 text-muted">
          Add an adult to the household to compare the agreed split with what
          actually happened each month.
        </p>
      ) : (
        <>
          <div className="mt-4 space-y-4">
            {report.members.map((summary) => {
              const member = adults.find((adult) => adult.id === summary.memberId);
              const label = personName(member, currentMemberId);
              return (
                <div key={summary.memberId}>
                  <div className="flex items-center gap-2.5">
                    {member && <Avatar member={member} size="sm" />}
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5">
                        <span className="truncate text-[12px] font-semibold text-deep">
                          {label}
                        </span>
                        <span className="text-[10.5px] text-muted">
                          Agreed{" "}
                          {summary.agreedPct !== null
                            ? `${summary.agreedPct}%`
                            : "—"}{" "}
                          · Actual{" "}
                          {summary.actualPct !== null
                            ? `${summary.actualPct}%`
                            : "—"}
                        </span>
                      </div>
                      <p className="mt-0.5 text-[10px] text-muted">
                        {formatPoints(summary.points)} pts from{" "}
                        {summary.tasks} {summary.tasks === 1 ? "task" : "tasks"}
                      </p>
                    </div>
                  </div>
                  <div className="mt-2">
                    <AgreementTrack
                      summary={summary}
                      label={`${label} in ${report.month.label}`}
                    />
                  </div>
                </div>
              );
            })}
          </div>

          <p className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-[10.5px] text-muted">
            <span className="inline-flex items-center gap-1.5">
              <span className="inline-block h-1.5 w-4 rounded-full bg-deep/25" />
              agreed target (thin)
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="inline-block h-3 w-4 rounded-full bg-teal" />
              actual this month (thick)
            </span>
          </p>
        </>
      )}

      <div className="mt-5 border-t border-line/70 pt-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-teal">
              Week by week
            </p>
            <h3 className="mt-0.5 font-display text-xl font-medium tracking-[-0.02em] text-deep">
              Drill into a historic week
            </h3>
          </div>
          <p className="text-[10.5px] text-muted">
            Sunday to Saturday · full weeks · pick a week to see its tasks
          </p>
        </div>

        {report.weeks.length === 0 ? (
          <p className="mt-3 rounded-xl border border-dashed border-line px-3.5 py-3 text-[11px] leading-5 text-muted">
            No weeks have started in this month yet.
          </p>
        ) : (
          <ul className="mt-3 space-y-2">
            {report.weeks.map((week) => {
              const selected = report.selectedWeekKey === week.week.key;
              return (
                <li key={week.week.key}>
                  <Link
                    href={reportHref(
                      report.month.key,
                      selected ? null : week.week.key,
                    )}
                    aria-current={selected ? "true" : undefined}
                    className={cn(
                      "block rounded-2xl border p-3 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal",
                      selected
                        ? "border-teal bg-wash/70"
                        : "border-line bg-paper hover:border-seaglass hover:bg-wash/30",
                    )}
                  >
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <span className="text-[12px] font-semibold text-deep">
                        {week.week.label}
                      </span>
                      <span className="text-[10.5px] text-muted">
                        {week.tasks} {week.tasks === 1 ? "task" : "tasks"} ·{" "}
                        {formatPoints(week.totalPoints)} pts
                        <span className="ml-2 font-semibold text-teal">
                          {selected ? "Hide tasks" : "View tasks"}
                        </span>
                      </span>
                    </div>
                    <div className="mt-2">
                      <CompactWeekAgreement
                        week={week}
                        members={members}
                        currentMemberId={currentMemberId}
                      />
                    </div>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}

        {selectedWeek && (
          <div className="mt-4 rounded-2xl border border-teal/40 bg-wash/40 p-3.5">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h4 className="text-[12.5px] font-semibold text-deep">
                {selectedWeek.week.label}
              </h4>
              <span className="text-[10.5px] text-muted">
                {selectedWeek.tasks}{" "}
                {selectedWeek.tasks === 1 ? "task" : "tasks"} ·{" "}
                {formatPoints(selectedWeek.totalPoints)} pts
              </span>
            </div>
            {selectedWeek.completions.length === 0 ? (
              <p className="mt-2 text-[11px] leading-5 text-muted">
                No tasks were completed in this week.
              </p>
            ) : (
              <div className="mt-3 space-y-3">
                {orderedCompletionGroups.map((group) => {
                  const points = group.records.reduce(
                    (sum, record) => sum + record.points,
                    0,
                  );
                  return (
                    <div key={group.id}>
                      <p className="flex items-baseline justify-between gap-2 text-[10.5px] font-semibold uppercase tracking-[0.1em] text-muted">
                        <span>{group.label}</span>
                        <span className="font-medium normal-case tracking-normal">
                          {formatPoints(points)} pts ·{" "}
                          {group.records.length}{" "}
                          {group.records.length === 1 ? "task" : "tasks"}
                        </span>
                      </p>
                      <ul className="mt-1 space-y-1">
                        {group.records.map((record) => {
                          const room = record.room_id
                            ? roomById.get(record.room_id)
                            : undefined;
                          return (
                            <li
                              key={record.id}
                              className="flex items-baseline justify-between gap-3 rounded-xl bg-paper px-2.5 py-1.5 text-[11px]"
                            >
                              <span className="min-w-0">
                                <span className="block truncate font-medium text-deep">
                                  {record.title}
                                </span>
                                <span className="block truncate text-[10px] text-muted">
                                  {room
                                    ? `${room.emoji} ${room.name}`
                                    : "🏠 Whole house"}
                                  {record.completed_at
                                    ? ` · ${formatDateTime(record.completed_at)}`
                                    : ""}
                                </span>
                              </span>
                              <span className="shrink-0 font-semibold text-deep">
                                {formatPoints(record.points)} pts
                              </span>
                            </li>
                          );
                        })}
                      </ul>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>
      </Card>
    </div>
  );
}
