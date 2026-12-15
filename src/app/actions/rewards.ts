"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getActionContext, friendlySupabaseError } from "@/lib/action-context";
import { getHouseholdRewards, getHouseholdTasks } from "@/lib/data";
import { isAdult } from "@/lib/permissions";
import { isMissingSchemaError, SCHEMA_UPGRADE_HINT } from "@/lib/schema";
import type { ActionState, KidReward } from "@/lib/types";

const rewardSchema = z.object({
  memberId: z.string().uuid("Choose a child."),
  title: z.string().trim().min(1, "Give the prize a name.").max(80),
  emoji: z.string().trim().max(12).default("🎁"),
  stars: z.coerce
    .number()
    .int("Use a whole number of stars.")
    .min(1, "Choose at least one star.")
    .max(10000, "Keep the star goal under 10,000."),
});

function refreshRewards() {
  revalidatePath("/app", "layout");
  revalidatePath("/app/kids");
}

function missingSchema(error: { code?: string; message: string }) {
  return isMissingSchemaError(error)
    ? { error: SCHEMA_UPGRADE_HINT }
    : { error: friendlySupabaseError(error.message) };
}

export async function addRewardAction(
  _previousState: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const context = await getActionContext();
  if ("error" in context) return { error: context.error };
  if (!isAdult(context.member)) {
    return { error: "Only a grown-up can add a prize." };
  }

  const parsed = rewardSchema.safeParse({
    memberId: formData.get("memberId"),
    title: formData.get("title"),
    emoji: formData.get("emoji") || "🎁",
    stars: formData.get("stars"),
  });
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Check the prize." };
  }

  const { data: child } = await context.supabase
    .from("household_members")
    .select("id, role")
    .eq("id", parsed.data.memberId)
    .eq("household_id", context.household.id)
    .maybeSingle();

  if (!child || child.role !== "child") {
    return { error: "Choose a child in this household." };
  }

  const { error } = await context.supabase.from("kid_rewards").insert({
    household_id: context.household.id,
    member_id: parsed.data.memberId,
    title: parsed.data.title,
    emoji: parsed.data.emoji || "🎁",
    stars: parsed.data.stars,
    created_by: context.user.id,
  });

  if (error) return missingSchema(error);

  refreshRewards();
  return { success: "Prize added to the star jar." };
}

export async function claimRewardAction(rewardId: string): Promise<ActionState> {
  const context = await getActionContext();
  if ("error" in context) return { error: context.error };
  if (!isAdult(context.member)) {
    return { error: "Only a grown-up can hand out a prize." };
  }
  if (!z.string().uuid().safeParse(rewardId).success) {
    return { error: "That prize could not be found." };
  }

  const { data: reward, error } = await context.supabase
    .from("kid_rewards")
    .select("*")
    .eq("id", rewardId)
    .eq("household_id", context.household.id)
    .maybeSingle();

  if (error) return missingSchema(error);
  if (!reward) return { error: "That prize could not be found." };

  const typed = reward as KidReward;
  if (typed.claimed_at) {
    return { error: "That prize has already been claimed." };
  }

  const { data: child } = await context.supabase
    .from("household_members")
    .select("id, display_name, role")
    .eq("id", typed.member_id)
    .eq("household_id", context.household.id)
    .maybeSingle();

  if (!child || child.role !== "child") {
    return { error: "That prize belongs to a child who is no longer here." };
  }

  const [tasks, rewards] = await Promise.all([
    getHouseholdTasks(context.supabase, context.household.id, {
      includeAllDone: true,
    }),
    getHouseholdRewards(context.supabase, context.household.id),
  ]);

  const earned = tasks
    .filter(
      (task) => task.status === "done" && task.completed_by === typed.member_id,
    )
    .reduce((sum, task) => sum + task.points, 0);
  const spent = rewards
    .filter(
      (entry) =>
        entry.member_id === typed.member_id && Boolean(entry.claimed_at),
    )
    .reduce((sum, entry) => sum + entry.stars, 0);
  const available = earned - spent;

  if (available < typed.stars) {
    return {
      error: `${child.display_name} has ${available} stars available. This prize needs ${typed.stars}.`,
    };
  }

  const now = new Date().toISOString();
  const { error: claimError } = await context.supabase
    .from("kid_rewards")
    .update({ claimed_at: now, claimed_by: context.member.id })
    .eq("id", rewardId)
    .eq("household_id", context.household.id)
    .is("claimed_at", null);

  if (claimError) return missingSchema(claimError);

  refreshRewards();
  return { success: `Prize claimed for ${child.display_name}.` };
}

export async function deleteRewardAction(rewardId: string): Promise<ActionState> {
  const context = await getActionContext();
  if ("error" in context) return { error: context.error };
  if (!isAdult(context.member)) {
    return { error: "Only a grown-up can remove a prize." };
  }
  if (!z.string().uuid().safeParse(rewardId).success) {
    return { error: "That prize could not be found." };
  }

  const { error } = await context.supabase
    .from("kid_rewards")
    .delete()
    .eq("id", rewardId)
    .eq("household_id", context.household.id);

  if (error) return missingSchema(error);

  refreshRewards();
  return { success: "Prize removed." };
}
