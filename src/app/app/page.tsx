import { cookies } from "next/headers";
import { LocalGreeting } from "@/components/local-greeting";
import { RoomsHome } from "@/components/rooms-home";
import { FairnessCheckinCard } from "@/components/fairness-checkin";
import { PageHeader } from "@/components/ui";
import { requireHousehold } from "@/lib/auth";
import { getViewerTimeZone } from "@/lib/request-time-zone";
import { startOfWeekInTimeZone } from "@/lib/time-zone";
import {
  fairnessSchemaReady,
  getFairnessCheckins,
  getHouseholdRooms,
  getHouseholdTasks,
  getMemberCompletedPoints,
} from "@/lib/data";
import { showKidsCorner } from "@/lib/permissions";
import { greeting } from "@/lib/utils";

export const metadata = { title: "Home" };

export default async function AppHomePage({
  searchParams,
}: {
  searchParams: Promise<{
    view?: string;
    filter?: string;
    completionError?: string;
    added?: string;
  }>;
}) {
  const [{ supabase, household, member, members }, params, cookieStore] =
    await Promise.all([requireHousehold(), searchParams, cookies()]);
  const sharedDevice =
    cookieStore.get("houseful_shared_device_mode")?.value === "on";
  const todoView: "mine" | "all" =
    params.view === "mine"
      ? "mine"
      : params.view === "all"
        ? "all"
        : sharedDevice
          ? "all"
          : "mine";
  const adults = members.filter((person) => person.role !== "child");
  // "current" = one-time check-in (redoable in Insights), not a weekly prompt.
  const periodKey = "current";
  const fairnessEnabled = household.fairness_enabled ?? true;
  const shouldFetchCheckins = fairnessEnabled && adults.length >= 2;
  // The home screen only displays this week's completed jobs. Sending the
  // whole completion history on every check-off was the biggest slowdown as
  // households accumulated months of recurring work.
  const timeZone = await getViewerTimeZone();
  const weekStart = startOfWeekInTimeZone(new Date(), timeZone);

  const [tasks, rooms, fairnessReady, checkins, earnedPoints] =
    await Promise.all([
      getHouseholdTasks(supabase, household.id, {
        // A one-day buffer keeps the local week complete across timezone
        // differences between the server and the household's device.
        doneSince: new Date(
          weekStart.getTime() - 24 * 60 * 60 * 1000,
        ).toISOString(),
      }),
      getHouseholdRooms(supabase, household.id),
      fairnessSchemaReady(supabase, household.id),
      shouldFetchCheckins
        ? getFairnessCheckins(supabase, household.id, periodKey)
        : Promise.resolve([]),
      getMemberCompletedPoints(supabase, household.id, member.id),
    ]);

  const kids = members.filter((person) => person.role === "child");
  const revealed =
    adults.length > 0 && adults.every((adult) => checkins.some((c) => c.member_id === adult.id));
  // Defense in depth: never expose others' responses until everyone has submitted.
  const visibleCheckins = revealed
    ? checkins
    : checkins.filter((c) => c.member_id === member.id);
  const myCheckin = visibleCheckins.find((c) => c.member_id === member.id);
  // Show only at the beginning (until this adult has checked in). Redo lives in Insights.
  const showCheckinPrompt =
    fairnessEnabled && adults.length >= 2 && member.role !== "child" && !myCheckin;

  return (
    <div>
      <PageHeader
        eyebrow={household.name}
        title={
          <LocalGreeting
            name={member.display_name}
            fallback={greeting(timeZone)}
            sharedDevice={sharedDevice}
          />
        }
      />
      {showCheckinPrompt && (!fairnessReady ? (
        <div className="mb-5 rounded-[22px] border border-dashed border-seaglass bg-paper p-5 shadow-soft">
          <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-teal">Perception check-in</p>
          <h2 className="mt-1 font-display text-2xl font-medium tracking-[-0.03em] text-deep">How does it feel right now?</h2>
          <p className="mt-2 text-[12px] leading-5 text-muted">
            This check-in needs the latest database update. Run the newest Supabase migration, then each adult can privately share how the load feels.
          </p>
        </div>
      ) : (
        <div className="mb-5">
          <FairnessCheckinCard
            adults={adults}
            currentMemberId={member.id}
            checkins={visibleCheckins}
            revealed={revealed}
          />
        </div>
      ))}
      <RoomsHome
        rooms={rooms}
        tasks={tasks}
        member={member}
        household={household}
        kids={kids}
        showKids={showKidsCorner(household, members)}
        householdName={household.name}
        memberCount={members.length}
        inviteCode={household.invite_code}
        earnedPoints={earnedPoints}
        members={members}
        sharedDevice={sharedDevice}
        todoView={todoView}
        unassignedFilter={params.filter === "unassigned"}
        completionError={params.completionError}
        addedTaskId={params.added}
        timeZone={timeZone}
      />
    </div>
  );
}
