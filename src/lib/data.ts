import { cache } from "react";
import type {
  CompletionRecord,
  FairnessCheckin,
  FeedPost,
  HouseholdVacation,
  KidReward,
  Room,
  Task,
} from "@/lib/types";
import type { HouseholdContext } from "@/lib/auth";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { isMissingSchemaError } from "@/lib/schema";
import type { AssignedWorkloadTask } from "@/lib/utils";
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

const readySchemas = new Set<string>();
let memberPointsRpcMissing = false;
let memberTotalsRpcMissing = false;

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
  if (readySchemas.has("feed_posts")) return true;

  const { error } = await supabase
    .from("feed_posts")
    .select("id", { count: "exact", head: true })
    .eq("household_id", householdId)
    .limit(1);

  if (!error) readySchemas.add("feed_posts");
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
  if (readySchemas.has("display_preferences")) return true;

  const { error } = await supabase
    .from("households")
    .select("feed_autopost, feed_autopost_hour, feed_last_autopost_at", {
      count: "exact",
      head: true,
    })
    .eq("id", householdId)
    .limit(1);

  if (!error) readySchemas.add("display_preferences");
  return !error;
}

const RECENT_DONE_WINDOW_DAYS = 60;

async function loadHouseholdTasks(
  supabase: HouseholdContext["supabase"],
  householdId: string,
  options: {
    includeAllDone?: boolean;
    doneSince?: string | Date;
    openOnly?: boolean;
  } = {},
): Promise<Task[]> {
  if (!isSupabaseConfigured()) {
    return options.openOnly
      ? DEMO_TASKS.filter((task) => task.status !== "done")
      : DEMO_TASKS;
  }

  let query = supabase
    .from("tasks")
    .select(taskSelect)
    .eq("household_id", householdId);

  if (options.openOnly) {
    query = query.neq("status", "done");
  } else if (!options.includeAllDone) {
    const cutoff = options.doneSince
      ? new Date(options.doneSince)
      : new Date();
    if (!options.doneSince) {
      cutoff.setDate(cutoff.getDate() - RECENT_DONE_WINDOW_DAYS);
    }
    query = query.or(`status.neq.done,completed_at.gte.${cutoff.toISOString()}`);
  }

  const { data, error } = await query.order("created_at", { ascending: false });

  if (error) {
    throw new Error(`Could not load household tasks: ${error.message}`);
  }

  return ((data ?? []) as RawTask[]).map(normalizeTask);
}

export const getHouseholdTasks = cache(loadHouseholdTasks);

type RawWorkloadTask = {
  status: Task["status"];
  points: number;
  duration_minutes: number | null;
  assignees?: { member_id: string }[] | null;
};

/**
 * Lightweight all-status assignment data for the "Who has what" summary. It
 * skips rooms, member profiles and task text so completed history stays cheap
 * to include alongside the open task list.
 */
export async function getHouseholdWorkloadTasks(
  supabase: HouseholdContext["supabase"],
  householdId: string,
): Promise<AssignedWorkloadTask[]> {
  if (!isSupabaseConfigured()) return DEMO_TASKS;

  const { data, error } = await supabase
    .from("tasks")
    .select(
      "status, points, duration_minutes, assignees:task_assignees(member_id)",
    )
    .eq("household_id", householdId);

  if (error) {
    throw new Error(`Could not load assigned cards: ${error.message}`);
  }

  return ((data ?? []) as RawWorkloadTask[]).map((row) => ({
    status: row.status,
    points: row.points,
    duration_minutes: row.duration_minutes,
    assignees: (row.assignees ?? []).map((assignee) => ({
      id: assignee.member_id,
    })),
  }));
}

/**
 * All-time points a member has earned. Uses the aggregate RPC when the speed
 * migration is present so the home page never has to download every past
 * completion; falls back to a compact points-only query before it is applied.
 */
export async function getMemberCompletedPoints(
  supabase: HouseholdContext["supabase"],
  householdId: string,
  memberId: string,
): Promise<number> {
  if (!isSupabaseConfigured()) {
    return DEMO_TASKS.filter(
      (task) => task.status === "done" && task.completed_by === memberId,
    ).reduce((sum, task) => sum + task.points, 0);
  }

  if (!memberPointsRpcMissing) {
    const { data, error } = await supabase.rpc("member_completed_points", {
      p_household_id: householdId,
      p_member_id: memberId,
    });
    if (!error && typeof data === "number") return data;
    if (error && isMissingSchemaError(error)) memberPointsRpcMissing = true;
  }

  const { data: rows } = await supabase
    .from("tasks")
    .select("points")
    .eq("household_id", householdId)
    .eq("status", "done")
    .eq("completed_by", memberId);
  return ((rows ?? []) as { points: number }[]).reduce(
    (sum, row) => sum + row.points,
    0,
  );
}

export type MemberPointTotals = Map<
  string,
  { points: number; count: number }
>;

/**
 * All-time completed points and job counts per member in one household.
 * Uses a grouped RPC so Insights, Feed and Kids never download the whole
 * completion history just to add up totals.
 */
async function loadHouseholdMemberPoints(
  supabase: HouseholdContext["supabase"],
  householdId: string,
): Promise<MemberPointTotals> {
  const totals: MemberPointTotals = new Map();

  const add = (memberId: string | null, points: number, count: number) => {
    if (!memberId) return;
    const current = totals.get(memberId) ?? { points: 0, count: 0 };
    totals.set(memberId, {
      points: current.points + points,
      count: current.count + count,
    });
  };

  if (!isSupabaseConfigured()) {
    for (const task of DEMO_TASKS) {
      if (task.status === "done") add(task.completed_by, task.points, 1);
    }
    return totals;
  }

  if (!memberTotalsRpcMissing) {
    const { data, error } = await supabase.rpc("household_member_points", {
      p_household_id: householdId,
    });
    if (!error) {
      for (const row of (data ?? []) as {
        member_id: string | null;
        total_points: number | string;
        completed_count: number | string;
      }[]) {
        add(
          row.member_id,
          Number(row.total_points ?? 0),
          Number(row.completed_count ?? 0),
        );
      }
      return totals;
    }
    if (isMissingSchemaError(error)) memberTotalsRpcMissing = true;
  }

  const { data: rows } = await supabase
    .from("tasks")
    .select("completed_by, points")
    .eq("household_id", householdId)
    .eq("status", "done");
  for (const row of (rows ?? []) as {
    completed_by: string | null;
    points: number;
  }[]) {
    add(row.completed_by, row.points, 1);
  }
  return totals;
}

export const getHouseholdMemberPoints = cache(loadHouseholdMemberPoints);

export async function rewardsSchemaReady(
  supabase: HouseholdContext["supabase"],
  householdId: string,
): Promise<boolean> {
  if (!isSupabaseConfigured()) return false;
  if (readySchemas.has("kid_rewards")) return true;

  const { error } = await supabase
    .from("kid_rewards")
    .select("id", { count: "exact", head: true })
    .eq("household_id", householdId)
    .limit(1);

  if (!error) readySchemas.add("kid_rewards");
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
  if (readySchemas.has("household_vacations")) return true;

  const { error } = await supabase
    .from("household_vacations")
    .select("id", { count: "exact", head: true })
    .eq("household_id", householdId)
    .limit(1);

  if (!error) readySchemas.add("household_vacations");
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
  if (readySchemas.has("fairness_checkins")) return true;

  const { error } = await supabase
    .from("fairness_checkins")
    .select("id", { count: "exact", head: true })
    .eq("household_id", householdId)
    .limit(1);

  if (!error) readySchemas.add("fairness_checkins");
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

export async function getTaskById(
  supabase: HouseholdContext["supabase"],
  taskId: string,
): Promise<Task | null> {
  if (!isSupabaseConfigured()) {
    return DEMO_TASKS.find((task) => task.id === taskId) ?? null;
  }
  const { data, error } = await supabase
    .from("tasks")
    .select(taskSelect)
    .eq("id", taskId)
    .maybeSingle();
  if (error) return null;
  return data ? normalizeTask(data as RawTask) : null;
}

export async function getHouseholdCompletions(
  supabase: HouseholdContext["supabase"],
  householdId: string,
  start: Date,
  end: Date,
): Promise<CompletionRecord[]> {
  if (!isSupabaseConfigured()) {
    return DEMO_TASKS.filter(
      (task) =>
        task.status === "done" &&
        task.completed_at &&
        new Date(task.completed_at).getTime() >= start.getTime() &&
        new Date(task.completed_at).getTime() < end.getTime(),
    ).map((task) => ({
      id: task.id,
      title: task.title,
      points: task.points,
      completed_at: task.completed_at,
      completed_by: task.completed_by,
      room_id: task.room_id,
    }));
  }
  const { data, error } = await supabase
    .from("tasks")
    .select("id, title, points, completed_at, completed_by, room_id")
    .eq("household_id", householdId)
    .eq("status", "done")
    .gte("completed_at", start.toISOString())
    .lt("completed_at", end.toISOString())
    .order("completed_at", { ascending: false })
    .limit(1000);
  if (error) return [];
  return (data ?? []) as CompletionRecord[];
}

export async function getHouseholdTask(
  supabase: HouseholdContext["supabase"],
  householdId: string,
  taskId: string,
): Promise<Task | null> {
  if (!isSupabaseConfigured()) {
    return DEMO_TASKS.find((task) => task.id === taskId) ?? null;
  }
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

async function loadHouseholdRooms(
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

export const getHouseholdRooms = cache(loadHouseholdRooms);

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
