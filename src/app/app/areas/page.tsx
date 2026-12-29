import { LayoutGrid, Plus } from "lucide-react";
import { AppEmoji } from "@/components/app-emoji";
import { RoomPlanner } from "@/components/room-planner";
import { ButtonLink, PageHeader } from "@/components/ui";
import { requireHousehold } from "@/lib/auth";
import {
  getHouseholdRooms,
  getHouseholdTasks,
  getHouseholdWorkloadTasks,
} from "@/lib/data";
import { isAdmin } from "@/lib/permissions";
import { roomHeat } from "@/lib/utils";

export const metadata = { title: "Areas" };

export default async function RoomsPage() {
  const { supabase, household, member, members } = await requireHousehold();
  const [tasks, rooms, workloadTasks] = await Promise.all([
    getHouseholdTasks(supabase, household.id, { openOnly: true }),
    getHouseholdRooms(supabase, household.id),
    getHouseholdWorkloadTasks(supabase, household.id),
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
        eyebrow="Areas"
        title="See the whole house, area by area."
        description="See how each area is doing and where to start. Tasks rise as they wait, so you can act on what matters first and keep the rhythm going."
        action={
          <div className="flex flex-wrap items-center gap-2">
            {hottest && hottest.heat.score > 0 && (
              <span className="inline-flex items-center gap-2 rounded-2xl border border-line bg-paper px-3 py-2 text-[11px] text-muted shadow-soft">
                <span className="text-base">
                  <AppEmoji
                    emoji={hottest.room.emoji}
                    fallback={hottest.room.name.trim().charAt(0).toUpperCase()}
                  />
                </span>
                <span>
                  <span className="font-semibold text-deep">
                    {hottest.room.name}
                  </span>{" "}
                  is the next area to check
                </span>
              </span>
            )}
            {isAdmin(member) && (
              <ButtonLink href="/app/setup" variant="secondary" size="sm">
                <Plus className="h-3.5 w-3.5" />
                Area setup wizard
              </ButtonLink>
            )}
          </div>
        }
      />

      <RoomPlanner
        household={household}
        rooms={rooms}
        tasks={tasks}
        members={members}
        workloadTasks={workloadTasks}
        currentMember={member}
      />

      <div className="mt-8 flex items-center gap-2 rounded-2xl bg-mist/60 px-4 py-3.5 text-[11px] text-muted">
        <LayoutGrid className="h-3.5 w-3.5 shrink-0 text-teal" />
        <p>
          Members: {members.length} · every task belongs to the house before it
          belongs to a person.
        </p>
      </div>
    </div>
  );
}
