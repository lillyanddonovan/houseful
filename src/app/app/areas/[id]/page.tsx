import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import { RoomDetailView } from "@/components/room-detail-view";
import { requireHousehold } from "@/lib/auth";
import { getHouseholdRooms, getHouseholdTasks } from "@/lib/data";
import { getViewerTimeZone } from "@/lib/request-time-zone";
import { startOfWeekInTimeZone } from "@/lib/time-zone";

export const metadata = { title: "Area tasks" };

export default async function RoomDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{
    view?: string;
    completionError?: string;
    completed?: string;
  }>;
}) {
  const [{ id }, query, cookieStore] = await Promise.all([
    params,
    searchParams,
    cookies(),
  ]);
  const sharedDevice =
    cookieStore.get("houseful_shared_device_mode")?.value === "on";
  const todoView: "mine" | "all" =
    query.view === "mine" ? "mine" : "all";
  const { supabase, household, member, members } = await requireHousehold();
  const timeZone = await getViewerTimeZone();
  const [rooms, tasks] = await Promise.all([
    getHouseholdRooms(supabase, household.id),
    getHouseholdTasks(supabase, household.id, {
      doneSince: new Date(
        startOfWeekInTimeZone(new Date(), timeZone).getTime() -
          24 * 60 * 60 * 1000,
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
        members={members}
        household={household}
        currentMember={member}
        sharedDevice={sharedDevice}
        todoView={todoView}
        completionError={query.completionError}
        showCompleted={query.completed === "1"}
        timeZone={timeZone}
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
      members={members}
      household={household}
      currentMember={member}
      sharedDevice={sharedDevice}
      todoView={todoView}
      completionError={query.completionError}
      showCompleted={query.completed === "1"}
      timeZone={timeZone}
    />
  );
}
