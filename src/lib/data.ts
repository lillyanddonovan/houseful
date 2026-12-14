import type {
  FairnessCheckin,
  FeedPost,
  HouseholdVacation,
  KidReward,
  Room,
  Task,
} from "@/lib/types";
import type { HouseholdContext } from "@/lib/auth";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { DEMO_FEED, DEMO_ROOMS, DEMO_TASKS } from "@/lib/demo";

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

/**
 * The Feed tab needs the feed migration. When it has not been applied yet we
 * want the rest of the house to keep working, so this check is deliberately
 * forgiving: any failure simply reports "not ready".
 */
export async function feedSchemaReady(
  supabase: HouseholdContext["supabase"],
  householdId: string,
): Promise<boolean> {
  if (!isSupabaseConfigured()) return true;

  const { error } = await supabase
    .from("feed_posts")
    .select("id", { count: "exact", head: true })
    .eq("household_id", householdId)
    .limit(1);

  return !error;
}

/**
 * The display settings gained auto-post columns in the newest migration. The
 * rest of the display form should keep working before that migration lands,
 * so check the columns themselves rather than treating the whole form as
 * unavailable.
 */
export async function displayPreferencesReady(
  supabase: HouseholdContext["supabase"],
  householdId: string,
): Promise<boolean> {
  if (!isSupabaseConfigured()) return true;

  const { error } = await supabase
    .from("households")
    .select("feed_autopost, feed_autopost_hour, feed_last_autopost_at", {
      count: "exact",
      head: true,
    })
    .eq("id", householdId)
    .limit(1);

  return !error;
}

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

export async function rewardsSchemaReady(
  supabase: HouseholdContext["supabase"],
  householdId: string,
): Promise<boolean> {
  if (!isSupabaseConfigured()) return false;

  const { error } = await supabase
    .from("kid_rewards")
    .select("id", { count: "exact", head: true })
    .eq("household_id", householdId)
    .limit(1);

  return !error;
}

export async function getHouseholdRewards(
  supabase: HouseholdContext["supabase"],
  householdId: string,
): Promise<KidReward[]> {
  if (!isSupabaseConfigured()) return [];

  const { data, error } = await supabase
    .from("kid_rewards")
    .select("*")
    .eq("household_id", householdId)
    .order("created_at", { ascending: true });

  if (error) return [];
  return (data ?? []) as KidReward[];
}

export async function vacationsSchemaReady(
  supabase: HouseholdContext["supabase"],
  householdId: string,
): Promise<boolean> {
  if (!isSupabaseConfigured()) return false;

  const { error } = await supabase
    .from("household_vacations")
    .select("id", { count: "exact", head: true })
    .eq("household_id", householdId)
    .limit(1);

  return !error;
}

export async function getHouseholdVacations(
  supabase: HouseholdContext["supabase"],
  householdId: string,
): Promise<HouseholdVacation[]> {
  if (!isSupabaseConfigured()) return [];

  const { data, error } = await supabase
    .from("household_vacations")
    .select("*")
    .eq("household_id", householdId)
    .order("starts_on", { ascending: true });

  if (error) return [];
  return (data ?? []) as HouseholdVacation[];
}

export async function fairnessSchemaReady(
  supabase: HouseholdContext["supabase"],
  householdId: string,
): Promise<boolean> {
  if (!isSupabaseConfigured()) return false;

  const { error } = await supabase
    .from("fairness_checkins")
    .select("id", { count: "exact", head: true })
    .eq("household_id", householdId)
    .limit(1);

  return !error;
}

export async function getFairnessCheckins(
  supabase: HouseholdContext["supabase"],
  householdId: string,
  periodKey: string,
): Promise<FairnessCheckin[]> {
  if (!isSupabaseConfigured()) return [];

  const { data, error } = await supabase
    .from("fairness_checkins")
    .select("*")
    .eq("household_id", householdId)
    .eq("period_key", periodKey);

  if (error) return [];
  return (data ?? []) as FairnessCheckin[];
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

type RawFeedPost = Omit<FeedPost, "member" | "hearts"> & {
  member?: FeedPost["member"];
  hearts?: { member_id: string }[] | null;
};

export async function getHouseholdFeed(
  supabase: HouseholdContext["supabase"],
  householdId: string,
  limit = 40,
): Promise<FeedPost[]> {
  if (!isSupabaseConfigured()) return DEMO_FEED;

  const { data, error } = await supabase
    .from("feed_posts")
    .select(
      "*, member:household_members!feed_posts_member_id_fkey(*), hearts:feed_hearts(member_id)",
    )
    .eq("household_id", householdId)
    .order("created_at", { ascending: false })
    .limit(limit);

  if (error) {
    throw new Error(`Could not load the feed: ${error.message}`);
  }

  return ((data ?? []) as RawFeedPost[]).map((post) => ({
    ...post,
    member: post.member ?? null,
    hearts: (post.hearts ?? []).map((heart) => heart.member_id),
  }));
}
