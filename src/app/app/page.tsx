import { headers } from "next/headers";
import { LocalGreeting } from "@/components/local-greeting";
import { RoomsHome } from "@/components/rooms-home";
import { FairnessCheckinCard } from "@/components/fairness-checkin";
import { PageHeader } from "@/components/ui";
import { requireHousehold } from "@/lib/auth";
import {
  fairnessSchemaReady,
  getFairnessCheckins,
  getHouseholdRooms,
  getHouseholdTasks,
} from "@/lib/data";
import { showKidsCorner } from "@/lib/permissions";
import { greeting } from "@/lib/utils";

export const metadata = { title: "Areas" };

export default async function AppHomePage() {
  const { supabase, household, member, members } = await requireHousehold();
  const adults = members.filter((person) => person.role !== "child");
  // "current" = one-time check-in (redoable in Insights), not a weekly prompt.
  const periodKey = "current";
  const fairnessEnabled = household.fairness_enabled ?? true;
  const shouldFetchCheckins = fairnessEnabled && adults.length >= 2;

  const [tasks, rooms, fairnessReady, checkins, headerList] = await Promise.all([
    getHouseholdTasks(supabase, household.id, { includeAllDone: true }),
    getHouseholdRooms(supabase, household.id),
    fairnessSchemaReady(supabase, household.id),
    shouldFetchCheckins
      ? getFairnessCheckins(supabase, household.id, periodKey)
      : Promise.resolve([]),
    headers(),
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
  const timeZone = headerList.get("x-vercel-ip-timezone");

  return (
    <div>
      <PageHeader
        eyebrow={household.name}
        title={
          <LocalGreeting
            name={member.display_name}
            fallback={greeting(timeZone)}
          />
        }
        description="Start with today’s jobs and the time you have, then tap an area to check what needs attention."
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
            periodKey={periodKey}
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
      />
    </div>
  );
}
