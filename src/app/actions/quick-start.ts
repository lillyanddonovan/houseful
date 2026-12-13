"use server";

import { revalidatePath } from "next/cache";
import { friendlySupabaseError, getActionContext } from "@/lib/action-context";
import { recordEvent } from "@/lib/analytics";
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

  await recordEvent(context, "quickstart_started", {
    jobs: QUICK_START_WEEK.length,
  });

  const today = new Date();
  let created = 0;

  for (const job of QUICK_START_WEEK) {
    const roomKey = job.roomName.trim().toLowerCase();
    let roomId = roomIdByName.get(roomKey);

    if (!roomId) {
      const { data, error } = await supabase
        .from("rooms")
        .insert({
          household_id: household.id,
          name: job.roomName,
          emoji: job.roomEmoji,
          sort_order: roomIdByName.size,
        })
        .select("id")
        .single();

      if (error) {
        // Another admin may have created the same room a moment ago.
        const { data: raced } = await supabase
          .from("rooms")
          .select("id")
          .eq("household_id", household.id)
          .ilike("name", job.roomName)
          .maybeSingle();
        if (!raced) return { error: friendlySupabaseError(error.message) };
        roomId = raced.id as string;
      } else {
        roomId = data.id as string;
      }
      roomIdByName.set(roomKey, roomId);
    }

    const key = taskKey(roomId, job.title);
    if (existingTaskKeys.has(key)) continue;

    const { data: task, error } = await supabase
      .from("tasks")
      .insert({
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
      })
      .select("id")
      .single();

    if (error) return { error: friendlySupabaseError(error.message) };

    const { error: assigneeError } = await supabase
      .from("task_assignees")
      .insert({ task_id: task.id as string, member_id: member.id });

    if (!assigneeError) {
      // The job is still useful without an assignee, so assignment is best-effort.
    }

    existingTaskKeys.add(key);
    created += 1;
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

  await recordEvent(context, "quickstart_completed", {
    jobs_created: created,
  });

  revalidatePath("/app", "layout");
  return {
    success:
      created > 0
        ? `${created} jobs are planned for the first week.`
        : "Your first jobs are already in place.",
  };
}
