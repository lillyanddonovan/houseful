import { ArrowUpRight, LayoutGrid, Plus } from "lucide-react";
import { RoomPlanner } from "@/components/room-planner";
import { ButtonLink, PageHeader } from "@/components/ui";
import { requireHousehold } from "@/lib/auth";
import { getHouseholdRooms, getHouseholdTasks } from "@/lib/data";
import { roomHeat } from "@/lib/utils";

export const metadata = { title: "Rooms & rhythms" };

export default async function RoomsPage() {
  const { supabase, household, member, members } = await requireHousehold();
  const [tasks, rooms] = await Promise.all([
    getHouseholdTasks(supabase, household.id),
    getHouseholdRooms(supabase, household.id),
  ]);

  const hottest = rooms
    .map((room) => ({
      room,
      heat: roomHeat(tasks.filter((task) => task.room_id === room.id)),
    }))
    .sort((a, b) => b.heat.score - a.heat.score)[0];

  return (
    <div>
      <PageHeader
        eyebrow="Rooms & rhythms"
        title="See the whole house, room by room."
        description="See which rooms need the most attention. Jobs rise as they wait, and the next layer of routines is always ready when the first one settles."
        action={
          <div className="flex flex-wrap items-center gap-2">
            {hottest && hottest.heat.score > 0 && (
              <span className="inline-flex items-center gap-2 rounded-2xl border border-line bg-paper px-3 py-2 text-[11px] text-muted shadow-soft">
                <span className="text-base">{hottest.room.emoji}</span>
                <span>
                  <span className="font-semibold text-deep">
                    {hottest.room.name}
                  </span>{" "}
                  needs the most attention
                </span>
              </span>
            )}
            <ButtonLink href="/app/setup" variant="secondary" size="sm">
              <Plus className="h-3.5 w-3.5" />
              Room setup wizard
            </ButtonLink>
          </div>
        }
      />

      <RoomPlanner
        household={household}
        rooms={rooms}
        tasks={tasks}
        currentMember={member}
      />

      <div className="mt-8 flex flex-col items-start justify-between gap-3 rounded-2xl bg-mist/60 px-4 py-3.5 text-[11px] text-muted sm:flex-row sm:items-center">
        <p className="inline-flex items-center gap-2">
          <LayoutGrid className="h-3.5 w-3.5 text-teal" />
          Members: {members.length} · every job belongs to the house before it
          belongs to a person.
        </p>
        <ButtonLink href="/app/household" variant="ghost" size="sm">
          Open the whole house
          <ArrowUpRight className="h-3.5 w-3.5" />
        </ButtonLink>
      </div>
    </div>
  );
}
