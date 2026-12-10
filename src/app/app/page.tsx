import { RoomsHome } from "@/components/rooms-home";
import { PageHeader } from "@/components/ui";
import { requireHousehold } from "@/lib/auth";
import { getHouseholdRooms, getHouseholdTasks } from "@/lib/data";
import { showKidsCorner } from "@/lib/permissions";
import { firstName, greeting } from "@/lib/utils";

export const metadata = { title: "Areas" };

export default async function AppHomePage() {
  const { supabase, household, member, members } = await requireHousehold();
  const [tasks, rooms] = await Promise.all([
    getHouseholdTasks(supabase, household.id),
    getHouseholdRooms(supabase, household.id),
  ]);

  const kids = members.filter((person) => person.role === "child");

  return (
    <div>
      <PageHeader
        eyebrow={household.name}
        title={`${greeting()}, ${firstName(member.display_name)}.`}
        description="Tap any area to see its tasks, when each one was last cleaned, and what needs attention."
      />
      <RoomsHome
        rooms={rooms}
        tasks={tasks}
        member={member}
        household={household}
        kids={kids}
        showKids={showKidsCorner(household, members)}
        householdName={household.name}
      />
    </div>
  );
}
