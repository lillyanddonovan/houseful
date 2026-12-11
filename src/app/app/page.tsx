import { headers } from "next/headers";
import { LocalGreeting } from "@/components/local-greeting";
import { RoomsHome } from "@/components/rooms-home";
import { PageHeader } from "@/components/ui";
import { requireHousehold } from "@/lib/auth";
import { getHouseholdRooms, getHouseholdTasks } from "@/lib/data";
import { showKidsCorner } from "@/lib/permissions";
import { greeting } from "@/lib/utils";

export const metadata = { title: "Areas" };

export default async function AppHomePage() {
  const { supabase, household, member, members } = await requireHousehold();
  const [tasks, rooms] = await Promise.all([
    getHouseholdTasks(supabase, household.id),
    getHouseholdRooms(supabase, household.id),
  ]);

  const kids = members.filter((person) => person.role === "child");
  const timeZone = (await headers()).get("x-vercel-ip-timezone");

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
