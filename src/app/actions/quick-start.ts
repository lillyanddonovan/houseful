"use server";

import { revalidatePath } from "next/cache";
import { friendlySupabaseError, getActionContext } from "@/lib/action-context";
import { recordEvent } from "@/lib/analytics";
import { isAdmin } from "@/lib/permissions";
import { QUICK_START_JOBS } from "@/lib/quick-start";
import { toDateKey } from "@/lib/utils";
import type { ActionState } from "@/lib/types";

/**
 * The one-click first run: create the three common areas, add one small job to
 * each, assign them to the person who tapped the button, and put them on
 * today's list. Idempotent enough to survive a double tap or a retry.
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
    supabase.from("tasks").select("id, title").eq("household_id", household.id),
  ]);

  const roomIdByName = new Map<string, string>(
    ((existingRooms ?? []) as { id: string; name: string }[]).map((room) => [
      room.name.trim().toLowerCase(),
      room.id,
    ]),
  );
  const existingTitles = new Set(
    ((existingTasks ?? []) as { title: string }[]).map((task) =>
      task.title.trim().toLowerCase(),
    ),
  );

  await recordEvent(context, "quickstart_started", {
    jobs: QUICK_START_JOBS.length,
  });

  const today = toDateKey(new Date());
  let created = 0;

  for (const job of QUICK_START_JOBS) {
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

    if (existingTitles.has(job.title.trim().toLowerCase())) continue;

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
        due_date: today,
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

    existingTitles.add(job.title.trim().toLowerCase());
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
        ? `${created} jobs are ready for today.`
        : "Your starter jobs are already in place.",
  };
}
