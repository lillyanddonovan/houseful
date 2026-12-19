"use server";

import { revalidatePath } from "next/cache";
import { friendlySupabaseError, getActionContext } from "@/lib/action-context";
import { recordEventAfter } from "@/lib/analytics-after";
import { isAdmin } from "@/lib/permissions";
import { QUICK_START_WEEK } from "@/lib/quick-start";
import { addDays, toDateKey } from "@/lib/utils";
import type { ActionState } from "@/lib/types";

/**
 * The one-click first run: create the three common areas, add a small first
 * week of jobs, assign them to the person who tapped the button, and put the
 * first three on today's list. Idempotent enough to survive a double tap or a
 * retry.
 */
export async function startWithThreeJobsAction(): Promise<ActionState> {
  const context = await getActionContext();
  if ("error" in context) return { error: context.error };
  if (!isAdmin(context.member)) {
    return { error: "Only household admins can start the house." };
  }

  const { supabase, household, member, user } = context;

  const [{ data: existingRooms }, { data: existingTasks }] = await Promise.all([
    supabase.from("rooms").select("id, name").eq("household_id", household.id),
    supabase
      .from("tasks")
      .select("id, title, room_id")
      .eq("household_id", household.id),
  ]);

  const roomIdByName = new Map<string, string>(
    ((existingRooms ?? []) as { id: string; name: string }[]).map((room) => [
      room.name.trim().toLowerCase(),
      room.id,
    ]),
  );
  const taskKey = (roomId: string, title: string) =>
    `${roomId}::${title.trim().toLowerCase()}`;
  const existingTaskKeys = new Set(
    ((existingTasks ?? []) as { title: string; room_id: string | null }[])
      .filter((task) => Boolean(task.room_id))
      .map((task) => taskKey(task.room_id as string, task.title)),
  );

  recordEventAfter(context, "quickstart_started", {
    jobs: QUICK_START_WEEK.length,
  });

  // Create any missing areas in one parallel wave instead of one by one.
  const missingRooms = new Map<string, { name: string; emoji: string }>();
  for (const job of QUICK_START_WEEK) {
    const roomKey = job.roomName.trim().toLowerCase();
    if (!roomIdByName.has(roomKey) && !missingRooms.has(roomKey)) {
      missingRooms.set(roomKey, {
        name: job.roomName,
        emoji: job.roomEmoji,
      });
    }
  }
  let nextSortOrder = roomIdByName.size;
  const roomResults = await Promise.all(
    Array.from(missingRooms.entries()).map(async ([roomKey, room]) => {
      const { data, error } = await supabase
        .from("rooms")
        .insert({
          household_id: household.id,
          name: room.name,
          emoji: room.emoji,
          sort_order: nextSortOrder++,
        })
        .select("id")
        .single();

      if (error) {
        // Another admin may have created the same room a moment ago.
        const { data: raced } = await supabase
          .from("rooms")
          .select("id")
          .eq("household_id", household.id)
          .ilike("name", room.name)
          .maybeSingle();
        if (!raced) return { error: friendlySupabaseError(error.message) };
        return { roomKey, roomId: raced.id as string };
      }
      return { roomKey, roomId: data.id as string };
    }),
  );
  for (const result of roomResults) {
    if ("error" in result) return { error: result.error };
    roomIdByName.set(result.roomKey, result.roomId);
  }

  const today = new Date();
  const taskRows: {
    household_id: string;
    room_id: string;
    title: string;
    notes: null;
    category: typeof QUICK_START_WEEK[number]["category"];
    status: "todo";
    priority: "medium";
    points: number;
    duration_minutes: number;
    frequency_interval: number;
    frequency_unit: typeof QUICK_START_WEEK[number]["frequencyUnit"];
    due_date: string;
    created_by: string;
  }[] = [];

  for (const job of QUICK_START_WEEK) {
    const roomKey = job.roomName.trim().toLowerCase();
    const roomId = roomIdByName.get(roomKey);
    if (!roomId) continue;

    const key = taskKey(roomId, job.title);
    if (existingTaskKeys.has(key)) continue;
    existingTaskKeys.add(key);

    taskRows.push({
      household_id: household.id,
      room_id: roomId,
      title: job.title,
      notes: null,
      category: job.category,
      status: "todo",
      priority: "medium",
      points: job.points,
      duration_minutes: job.durationMinutes,
      frequency_interval: job.frequencyInterval,
      frequency_unit: job.frequencyUnit,
      due_date: toDateKey(addDays(today, job.dayOffset ?? 0)),
      created_by: user.id,
    });
  }

  let created = 0;
  if (taskRows.length > 0) {
    const { data: createdTasks, error } = await supabase
      .from("tasks")
      .insert(taskRows)
      .select("id");

    if (error) return { error: friendlySupabaseError(error.message) };

    const createdRows = (createdTasks ?? []) as { id: string }[];
    created = createdRows.length;

    if (createdRows.length > 0) {
      // The job is still useful without an assignee, so assignment is best-effort.
      await supabase.from("task_assignees").insert(
        createdRows.map((task) => ({
          task_id: task.id,
          member_id: member.id,
        })),
      );
    }
  }

  const { error: householdError } = await supabase
    .from("households")
    .update({
      setup_completed_at:
        household.setup_completed_at ?? new Date().toISOString(),
    })
    .eq("id", household.id);

  if (householdError) {
    return { error: friendlySupabaseError(householdError.message) };
  }

  recordEventAfter(context, "quickstart_completed", {
    jobs_created: created,
  });

  revalidatePath("/app", "layout");
  return {
    success:
      created > 0
        ? `${created} tasks are planned for the first week.`
        : "Your first tasks are already in place.",
  };
}
