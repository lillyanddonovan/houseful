"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { friendlySupabaseError, getActionContext } from "@/lib/action-context";
import { isMissingSchemaError } from "@/lib/schema";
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

  // The button sends the state it wants, so a double tap or a stale page can
  // never accidentally undo a like that was already saved.
  let shouldLike = liked;
  if (shouldLike === undefined) {
    const { data: existing } = await context.supabase
      .from("feed_hearts")
      .select("post_id")
      .eq("post_id", postId)
      .eq("member_id", context.member.id)
      .maybeSingle();
    shouldLike = !existing;
  }

  // Prefer the atomic household-wide RPC: every member of the post's
  // household can like any post, including app/recap posts with no author.
  const { data: changed, error: rpcError } = await context.supabase.rpc(
    "toggle_feed_heart",
    { p_post_id: postId, p_liked: shouldLike },
  );
  if (!rpcError) {
    if (shouldLike && changed === true) {
      recordEventAfter(context, "heart_given", { post_id: postId });
    }
    // The client updates the heart optimistically. Skipping a route
    // revalidation here keeps the button instant instead of waiting for the
    // whole Feed page to re-render for one heart.
    return { success: shouldLike ? "Liked." : "Unliked." };
  }
  if (!isMissingSchemaError(rpcError)) {
    return { error: friendlySupabaseError(rpcError.message) };
  }

  // Fallback for a database that has not run the latest feed-heart migration.
  const { data: post } = await context.supabase
    .from("feed_posts")
    .select("id, household_id")
    .eq("id", postId)
    .eq("household_id", context.household.id)
    .maybeSingle();

  if (!post) return { error: "That post could not be found." };

  if (shouldLike) {
    const { error } = await context.supabase.from("feed_hearts").insert({
      post_id: postId,
      member_id: context.member.id,
    });
    // A duplicate means this member already liked the post; treat it as saved.
    if (error && error.code !== "23505") {
      return { error: friendlySupabaseError(error.message) };
    }
    if (!error) {
      recordEventAfter(context, "heart_given", { post_id: postId });
    }
  } else {
    const { error } = await context.supabase
      .from("feed_hearts")
      .delete()
      .eq("post_id", postId)
      .eq("member_id", context.member.id);
    if (error) return { error: friendlySupabaseError(error.message) };
  }

  return { success: shouldLike ? "Liked." : "Unliked." };
}

export async function shareTaskAction(taskId: string): Promise<ActionState> {
  const context = await getActionContext();
  if ("error" in context) return { error: context.error };
  if (!uuidSchema.safeParse(taskId).success) {
    return { error: "That task could not be found." };
  }

  const task = await getHouseholdTask(
    context.supabase,
    context.household.id,
    taskId,
  );
  if (!task) return { error: "That task could not be found." };
  if (task.status !== "done") {
    return { error: "Finish the task before sharing it." };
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
    // A manual Share is the one case where the post is in the poster's name.
    member_id: context.member.id,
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
