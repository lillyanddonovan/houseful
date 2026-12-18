import { notFound } from "next/navigation";
import { RoomDetailView } from "@/components/room-detail-view";
import { requireHousehold } from "@/lib/auth";
import { getHouseholdRooms, getHouseholdTasks } from "@/lib/data";
import { startOfWeek } from "@/lib/utils";

export const metadata = { title: "Area tasks" };

export default async function RoomDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const { supabase, household, member, members } = await requireHousehold();
  const [rooms, tasks] = await Promise.all([
    getHouseholdRooms(supabase, household.id),
    getHouseholdTasks(supabase, household.id, {
      doneSince: new Date(
        startOfWeek().getTime() - 24 * 60 * 60 * 1000,
      ).toISOString(),
    }),
  ]);

  if (id === "whole-house") {
    const roomTasks = tasks.filter((task) => !task.room_id);
    return (
      <RoomDetailView
        room={null}
        tasks={roomTasks}
        allTasks={tasks}
        rooms={rooms}
        members={members}
        household={household}
        currentMember={member}
      />
    );
  }

  const room = rooms.find((item) => item.id === id);
  if (!room) notFound();

  const roomTasks = tasks.filter((task) => task.room_id === room.id);

  return (
    <RoomDetailView
      room={room}
      tasks={roomTasks}
      allTasks={tasks}
      rooms={rooms}
      members={members}
      household={household}
      currentMember={member}
    />
  );
}
