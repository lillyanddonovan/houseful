"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { friendlySupabaseError, getActionContext } from "@/lib/action-context";
import { recordEventAfter } from "@/lib/analytics-after";
import { getHouseholdTask } from "@/lib/data";
import { isAdmin } from "@/lib/permissions";
import type { ActionState } from "@/lib/types";

const uuidSchema = z.string().uuid();

export async function toggleHeartAction(
  postId: string,
  liked?: boolean,
): Promise<ActionState> {
  const context = await getActionContext();
  if ("error" in context) return { error: context.error };
  if (!uuidSchema.safeParse(postId).success) {
    return { error: "That post could not be found." };
  }

  const { data: post } = await context.supabase
    .from("feed_posts")
    .select("id, household_id")
    .eq("id", postId)
    .eq("household_id", context.household.id)
    .maybeSingle();

  if (!post) return { error: "That post could not be found." };

  const { data: existing } = await context.supabase
    .from("feed_hearts")
    .select("post_id")
    .eq("post_id", postId)
    .eq("member_id", context.member.id)
    .maybeSingle();

  // The button sends the state it wants, so a double tap or a stale page can
  // never accidentally undo a like that was already saved.
  const shouldLike = liked ?? !existing;

  if (!shouldLike && existing) {
    const { error } = await context.supabase
      .from("feed_hearts")
      .delete()
      .eq("post_id", postId)
      .eq("member_id", context.member.id);
    if (error) return { error: friendlySupabaseError(error.message) };
  } else if (shouldLike && !existing) {
    const { error } = await context.supabase.from("feed_hearts").insert({
      post_id: postId,
      member_id: context.member.id,
    });
    if (error) return { error: friendlySupabaseError(error.message) };
    recordEventAfter(context, "heart_given", { post_id: postId });
  }

  revalidatePath("/app/feed");
  return { success: "Updated." };
}

export async function shareTaskAction(taskId: string): Promise<ActionState> {
  const context = await getActionContext();
  if ("error" in context) return { error: context.error };
  if (!uuidSchema.safeParse(taskId).success) {
    return { error: "That job could not be found." };
  }

  const task = await getHouseholdTask(
    context.supabase,
    context.household.id,
    taskId,
  );
  if (!task) return { error: "That job could not be found." };
  if (task.status !== "done") {
    return { error: "Finish the job before sharing it." };
  }

  const creditedMemberId = task.completed_by ?? context.member.id;
  const credited = task.assignees.find(
    (member) => member.id === creditedMemberId,
  );
  if (creditedMemberId !== context.member.id && !isAdmin(context.member)) {
    return { error: "You can only share work you finished." };
  }

  const { data: existing } = await context.supabase
    .from("feed_posts")
    .select("id")
    .eq("household_id", context.household.id)
    .eq("task_id", taskId)
    .eq("kind", "share")
    .maybeSingle();

  if (existing) return { success: "Already shared to the feed." };

  const name = credited?.display_name ?? context.member.display_name;
  const { error } = await context.supabase.from("feed_posts").insert({
    household_id: context.household.id,
    member_id: creditedMemberId,
    kind: "share",
    title: `${name} finished ${task.title}`,
    body: task.room
      ? `${task.room.emoji} ${task.room.name} · ${task.points} pts`
      : `${task.points} pts`,
    task_id: task.id,
    created_by: context.user.id,
  });

  if (error) return { error: friendlySupabaseError(error.message) };

  recordEventAfter(context, "task_shared", {
    task_id: task.id,
    points: task.points,
  });

  revalidatePath("/app/feed");
  return { success: "Shared to the feed." };
}
