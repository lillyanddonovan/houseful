import type { Room, Task } from "@/lib/types";
import type { HouseholdContext } from "@/lib/auth";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { DEMO_ROOMS, DEMO_TASKS } from "@/lib/demo";

type RawAssignee = {
  member: Task["assignees"][number] | null;
};

type RawTask = Omit<Task, "assignees" | "room"> & {
  assignees?: RawAssignee[] | null;
  room?: Room | null;
};

function normalizeTask(row: RawTask): Task {
  return {
    ...row,
    room: row.room ?? null,
    assignees: (row.assignees ?? [])
      .map((entry) => entry.member)
      .filter((member): member is Task["assignees"][number] =>
        Boolean(member),
      ),
  };
}

const taskSelect = "*, room:rooms(*), assignees:task_assignees(member:household_members(*))";

export async function getHouseholdTasks(
  supabase: HouseholdContext["supabase"],
  householdId: string,
): Promise<Task[]> {
  if (!isSupabaseConfigured()) return DEMO_TASKS;

  const { data, error } = await supabase
    .from("tasks")
    .select(taskSelect)
    .eq("household_id", householdId)
    .order("created_at", { ascending: false });

  if (error) {
    throw new Error(`Could not load household tasks: ${error.message}`);
  }

  return ((data ?? []) as RawTask[]).map(normalizeTask);
}

export async function getHouseholdTask(
  supabase: HouseholdContext["supabase"],
  householdId: string,
  taskId: string,
): Promise<Task | null> {
  const { data, error } = await supabase
    .from("tasks")
    .select(taskSelect)
    .eq("household_id", householdId)
    .eq("id", taskId)
    .maybeSingle();

  if (error) {
    throw new Error(`Could not load task: ${error.message}`);
  }

  return data ? normalizeTask(data as RawTask) : null;
}

export async function getHouseholdRooms(
  supabase: HouseholdContext["supabase"],
  householdId: string,
): Promise<Room[]> {
  if (!isSupabaseConfigured()) return DEMO_ROOMS;

  const { data, error } = await supabase
    .from("rooms")
    .select("*")
    .eq("household_id", householdId)
    .order("sort_order", { ascending: true })
    .order("created_at", { ascending: true });

  if (error) {
    throw new Error(`Could not load household rooms: ${error.message}`);
  }

  return (data ?? []) as Room[];
}
