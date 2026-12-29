"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import {
  friendlySupabaseError,
  getActionContext,
} from "@/lib/action-context";
import { recordEventAfter } from "@/lib/analytics-after";
import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { isAdmin } from "@/lib/permissions";
import type { ActionState, HouseholdRole } from "@/lib/types";

const emojiSchema = z.string().trim().max(12).default("🌿");
const colorSchema = z
  .string()
  .regex(/^#[0-9A-Fa-f]{6}$/)
  .default("#628B8D");

const createHouseholdSchema = z.object({
  householdName: z.string().trim().min(2, "Give your home a name.").max(80),
  displayName: z.string().trim().min(1, "Add your name.").max(60),
  emoji: emojiSchema,
  color: colorSchema,
});

const joinHouseholdSchema = z.object({
  inviteCode: z
    .string()
    .trim()
    .min(4, "Enter the household invite code.")
    .max(12),
  displayName: z.string().trim().min(1, "Add your name.").max(60),
  emoji: emojiSchema,
  color: colorSchema,
});

const settingsSchema = z.object({
  name: z.string().trim().min(2, "Give your home a name.").max(80),
  task_create_policy: z.enum(["everyone", "adults", "admins"]),
  task_edit_policy: z.enum(["everyone", "creator", "admins"]),
  task_complete_policy: z.enum(["everyone", "assignees", "admins"]),
});

const displayPreferencesSchema = z.object({
  show_kids_corner: z
    .enum(["true", "false"])
    .transform((value) => value === "true"),
  // Feed sharing is now per member; these remain optional so older payloads
  // still save without breaking.
  feed_frequency: z.enum(["daily", "weekly", "off"]).optional(),
  feed_autopost: z.enum(["instant", "daily", "off"]).optional(),
  feed_autopost_hour: z.coerce.number().int().min(0).max(23).optional(),
  fairness_enabled: z
    .enum(["true", "false"])
    .optional()
    .transform((value) => (value === undefined ? undefined : value === "true")),
});

const feedPreferencesSchema = z.object({
  feed_share_mode: z.enum(["items", "summary", "off"]),
  feed_summary_count: z.coerce.number().int().min(1).max(24).default(1),
  feed_summary_period: z.enum(["day", "week"]).default("week"),
});

const planMinutesSchema = z.union([
  z.literal(15),
  z.literal(30),
  z.literal(45),
  z.literal(60),
  z.null(),
]);

const resetHouseholdSchema = z.object({
  confirmName: z.string().trim().min(1, "Type the household name to confirm."),
});

const childSchema = z.object({
  displayName: z.string().trim().min(1, "Add their name.").max(60),
  emoji: emojiSchema,
  color: colorSchema,
});

/**
 * PostgREST reports unknown columns and functions with a few different codes
 * and messages depending on the client version. Treat them all as "the
 * migration has not been applied yet" so the older settings can still save.
 */
function isMissingSchemaError(error: { code?: string; message: string }) {
  return (
    error.code === "42703" ||
    error.code === "PGRST202" ||
    error.code === "PGRST204" ||
    /does not exist|could not find the .*(column|function)/i.test(error.message)
  );
}

export async function createHouseholdAction(
  _previousState: ActionState,
  formData: FormData,
): Promise<ActionState> {
  if (!isSupabaseConfigured()) {
    return { error: "Supabase is not configured yet." };
  }

  const parsed = createHouseholdSchema.safeParse({
    householdName: formData.get("householdName"),
    displayName: formData.get("displayName"),
    emoji: formData.get("emoji"),
    color: formData.get("color"),
  });

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Check your details." };
  }

  const supabase = await createClient();
  const { data: householdId, error } = await supabase.rpc("create_household", {
    p_name: parsed.data.householdName,
    p_display_name: parsed.data.displayName,
    p_emoji: parsed.data.emoji,
    p_color: parsed.data.color,
  });

  if (error) {
    return { error: friendlySupabaseError(error.message) };
  }

  if (householdId) {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    const { data: membership } = user
      ? await supabase
          .from("household_members")
          .select("id")
          .eq("user_id", user.id)
          .maybeSingle()
      : { data: null };

    recordEventAfter(
      {
        supabase,
        household: { id: householdId as string },
        member: membership ? { id: membership.id as string } : null,
      },
      "household_created",
    );
  }

  revalidatePath("/app", "layout");
  // The house opens on the first three jobs, not a long setup wizard. The
  // wizard stays at /app/setup as an optional, resumable path.
  redirect("/app");
}

export async function joinHouseholdAction(
  _previousState: ActionState,
  formData: FormData,
): Promise<ActionState> {
  if (!isSupabaseConfigured()) {
    return { error: "Supabase is not configured yet." };
  }

  const parsed = joinHouseholdSchema.safeParse({
    inviteCode: formData.get("inviteCode"),
    displayName: formData.get("displayName"),
    emoji: formData.get("emoji"),
    color: formData.get("color"),
  });

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Check your details." };
  }

  const supabase = await createClient();
  const { data: householdId, error } = await supabase.rpc("join_household", {
    p_code: parsed.data.inviteCode,
    p_display_name: parsed.data.displayName,
    p_emoji: parsed.data.emoji,
    p_color: parsed.data.color,
  });

  if (error) {
    return { error: friendlySupabaseError(error.message) };
  }

  if (householdId) {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    const [{ data: membership }, { count: memberCount }] = await Promise.all([
      user
        ? supabase
            .from("household_members")
            .select("id")
            .eq("user_id", user.id)
            .maybeSingle()
        : Promise.resolve({ data: null }),
      supabase
        .from("household_members")
        .select("id", { count: "exact", head: true })
        .eq("household_id", householdId),
    ]);

    const scope = {
      supabase,
      household: { id: householdId as string },
      member: membership ? { id: membership.id as string } : null,
    };

    recordEventAfter(scope, "household_joined");

    // The second person is the moment a task list becomes a household. Record
    // it once; funnel queries still dedupe by household.
    if ((memberCount ?? 0) === 2) {
      recordEventAfter(scope, "second_member_joined", {
        member_count: memberCount,
      });
    }
  }

  revalidatePath("/app", "layout");
  redirect("/app");
}

export async function saveHouseholdSettingsAction(
  _previousState: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const context = await getActionContext();
  if ("error" in context) return { error: context.error };
  if (!isAdmin(context.member)) {
    return { error: "Only household admins can change these settings." };
  }

  const parsed = settingsSchema.safeParse({
    name: formData.get("name"),
    task_create_policy: formData.get("task_create_policy"),
    task_edit_policy: formData.get("task_edit_policy"),
    task_complete_policy: formData.get("task_complete_policy"),
  });

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Check your settings." };
  }

  const { data: saved, error } = await context.supabase
    .from("households")
    .update(parsed.data)
    .eq("id", context.household.id)
    .select("id")
    .maybeSingle();

  if (error) return { error: friendlySupabaseError(error.message) };
  if (!saved) {
    return {
      error:
        "Those settings could not be saved. Please sign in again as a household admin.",
    };
  }

  revalidatePath("/app", "layout");
  return { success: "Household settings saved." };
}

export async function saveDisplayPreferencesAction(
  _previousState: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const context = await getActionContext();
  if ("error" in context) return { error: context.error };
  if (!isAdmin(context.member)) {
    return { error: "Only household admins can change these settings." };
  }

  const showKidsValue = formData.get("show_kids_corner");
  const fairnessValue = formData.get("fairness_enabled");
  const parsed = displayPreferencesSchema.safeParse({
    show_kids_corner: showKidsValue === "true" ? "true" : "false",
    feed_frequency: formData.get("feed_frequency") ?? undefined,
    feed_autopost: formData.get("feed_autopost") ?? undefined,
    feed_autopost_hour: formData.get("feed_autopost_hour") ?? undefined,
    fairness_enabled:
      fairnessValue === "true"
        ? "true"
        : fairnessValue === "false"
          ? "false"
          : "false",
  });

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Check your settings." };
  }

  // The auto-post controls are hidden until their migration is applied, so
  // only include those fields when the form actually sent them.
  const update = {
    show_kids_corner: parsed.data.show_kids_corner,
    ...(parsed.data.feed_frequency
      ? { feed_frequency: parsed.data.feed_frequency }
      : {}),
    ...(parsed.data.feed_autopost
      ? {
          feed_autopost: parsed.data.feed_autopost,
          feed_autopost_hour: parsed.data.feed_autopost_hour ?? 18,
        }
      : {}),
    ...(parsed.data.fairness_enabled !== undefined
      ? { fairness_enabled: parsed.data.fairness_enabled }
      : {}),
  };

  const { data: saved, error } = await context.supabase
    .from("households")
    .update(update)
    .eq("id", context.household.id)
    .select("id")
    .maybeSingle();

  if (error) {
    // Keep the older display settings usable until the auto-post migration is
    // applied: save the parts the database already understands.
    if (isMissingSchemaError(error)) {
      const { data: fallbackSaved, error: fallbackError } = await context.supabase
        .from("households")
        .update({
          show_kids_corner: parsed.data.show_kids_corner,
          ...(parsed.data.feed_frequency
            ? { feed_frequency: parsed.data.feed_frequency }
            : {}),
        })
        .eq("id", context.household.id)
        .select("id")
        .maybeSingle();

      if (fallbackError || !fallbackSaved) {
        return {
          error:
            "Display settings need the feed database migration applied first.",
        };
      }

      revalidatePath("/app", "layout");
      return {
        success:
          "Display settings saved. Feed auto-posting needs the latest database migration.",
      };
    }
    return { error: friendlySupabaseError(error.message) };
  }
  if (!saved) {
    return {
      error:
        "Those settings could not be saved. Please sign in again as a household admin.",
    };
  }

  revalidatePath("/app", "layout");
  return { success: "Display settings saved." };
}

export async function setHouseholdSummaryEnabledAction(
  enabled: boolean,
): Promise<ActionState> {
  const context = await getActionContext();
  if ("error" in context) return { error: context.error };
  if (!isAdmin(context.member)) {
    return { error: "Only household admins can change the Houseful summary." };
  }

  const { error } = await context.supabase
    .from("households")
    .update({
      feed_autopost: enabled ? "daily" : "off",
      feed_frequency: enabled ? "daily" : "off",
      // Turning it on should produce a fresh catch-up summary on the next
      // feed visit instead of waiting for the next 18:00 window.
      ...(enabled
        ? { feed_last_autopost_at: null, feed_last_summarised_at: null }
        : {}),
    })
    .eq("id", context.household.id);

  if (error) {
    if (isMissingSchemaError(error)) {
      return {
        error:
          "The Houseful summary needs the latest database update. Run the newest Supabase migration in the SQL editor, then try again.",
      };
    }
    return { error: friendlySupabaseError(error.message) };
  }

  revalidatePath("/app", "layout");
  return {
    success: enabled
      ? "Houseful daily summary turned on."
      : "Houseful daily summary turned off.",
  };
}

export async function saveFeedPreferencesAction(
  _previousState: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const context = await getActionContext();
  if ("error" in context) return { error: context.error };

  const parsed = feedPreferencesSchema.safeParse({
    feed_share_mode: formData.get("feed_share_mode"),
    feed_summary_count: formData.get("feed_summary_count") ?? 1,
    feed_summary_period: formData.get("feed_summary_period") ?? "week",
  });
  if (!parsed.success) {
    return { error: "Check your feed sharing settings." };
  }

  const { error } = await context.supabase.rpc("update_my_feed_preferences", {
    p_share_mode: parsed.data.feed_share_mode,
    p_summary_count: parsed.data.feed_summary_count,
    p_summary_period: parsed.data.feed_summary_period,
  });
  if (error) {
    if (isMissingSchemaError(error) || error.code === "42883") {
      return {
        error:
          "Feed sharing preferences need the latest database update. Run the newest Supabase migration in the SQL editor, then try again.",
      };
    }
    return { error: friendlySupabaseError(error.message) };
  }

  revalidatePath("/app", "layout");
  return { success: "Feed sharing preferences saved." };
}

/**
 * Starts the household over without touching the signed-in account. Tasks,
 * rooms, feed posts and everyone else are removed; the admin keeps their login
 * and comes back to area setup with clean preferences. The SQL function checks
 * for an admin because deleting other members is beyond the normal member
 * policy.
 */
export async function resetHouseholdAction(
  _previousState: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const context = await getActionContext();
  if ("error" in context) return { error: context.error };
  if (!isAdmin(context.member)) {
    return {
      error: "Only a household admin can reset the whole household.",
    };
  }

  const parsed = resetHouseholdSchema.safeParse({
    confirmName: formData.get("confirmName"),
  });
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Check the confirmation." };
  }
  if (parsed.data.confirmName !== context.household.name) {
    return {
      error: "That does not match the household name. Nothing was changed.",
    };
  }

  const { error } = await context.supabase.rpc("reset_household");

  if (error) {
    if (error.code === "42883" || isMissingSchemaError(error)) {
      return {
        error:
          "Starting fresh needs the latest database migration applied first.",
      };
    }
    return { error: friendlySupabaseError(error.message) };
  }

  revalidatePath("/app", "layout");
  redirect("/app/setup?fresh=1");
}

/**
 * The daily time budget is a shared household preference. Storing it in the
 * household record means a plan chosen on a phone is the same plan a laptop
 * sees, and it survives cleared browser storage.
 */
export async function savePlanWindowAction(
  minutes: number | null,
): Promise<ActionState> {
  const context = await getActionContext();
  if ("error" in context) return { error: context.error };

  const parsed = planMinutesSchema.safeParse(minutes);
  if (!parsed.success) {
    return { error: "Choose a time budget from the list." };
  }

  const { error } = await context.supabase.rpc("set_plan_minutes", {
    p_minutes: parsed.data,
  });

  if (error) {
    if (error.code === "42883" || error.code === "42703") {
      return {
        error:
          "The daily time budget needs the daily-rhythm database migration applied first.",
      };
    }
    return { error: friendlySupabaseError(error.message) };
  }

  revalidatePath("/app", "layout");
  return { success: "Daily time budget saved." };
}

export async function addChildAction(
  _previousState: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const context = await getActionContext();
  if ("error" in context) return { error: context.error };
  if (!isAdmin(context.member)) {
    return { error: "Only household admins can add people." };
  }

  const parsed = childSchema.safeParse({
    displayName: formData.get("displayName"),
    emoji: formData.get("emoji"),
    color: formData.get("color"),
  });

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Check their details." };
  }

  const { error } = await context.supabase.from("household_members").insert({
    household_id: context.household.id,
    user_id: null,
    display_name: parsed.data.displayName,
    role: "child",
    emoji: parsed.data.emoji,
    color: parsed.data.color,
  });

  if (error) return { error: friendlySupabaseError(error.message) };

  const { count: memberCount } = await context.supabase
    .from("household_members")
    .select("id", { count: "exact", head: true })
    .eq("household_id", context.household.id);

  if ((memberCount ?? 0) === 2) {
    recordEventAfter(context, "second_member_joined", {
      member_count: memberCount,
      source: "child_profile",
    });
  }

  revalidatePath("/app", "layout");
  return { success: `${parsed.data.displayName} now has a kid profile.` };
}

export async function updateMemberRoleAction(
  _previousState: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const context = await getActionContext();
  if ("error" in context) return { error: context.error };
  if (!isAdmin(context.member)) {
    return { error: "Only household admins can change roles." };
  }

  const memberId = String(formData.get("memberId") ?? "");
  const role = String(formData.get("role") ?? "") as HouseholdRole;

  if (!["admin", "adult", "child"].includes(role)) {
    return { error: "Choose a valid role." };
  }

  const { data: target } = await context.supabase
    .from("household_members")
    .select("*")
    .eq("id", memberId)
    .eq("household_id", context.household.id)
    .maybeSingle();

  if (!target) return { error: "That person is not in this household." };
  if (target.id === context.member.id) {
    return { error: "You cannot change your own role." };
  }

  const { error } = await context.supabase
    .from("household_members")
    .update({ role })
    .eq("id", memberId)
    .eq("household_id", context.household.id);

  if (error) return { error: friendlySupabaseError(error.message) };

  revalidatePath("/app", "layout");
  return { success: "Role updated." };
}

export async function removeMemberAction(
  _previousState: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const context = await getActionContext();
  if ("error" in context) return { error: context.error };
  if (!isAdmin(context.member)) {
    return { error: "Only household admins can remove people." };
  }

  const memberId = String(formData.get("memberId") ?? "");
  if (memberId === context.member.id) {
    return { error: "You cannot remove yourself." };
  }

  const { data: target } = await context.supabase
    .from("household_members")
    .select("*")
    .eq("id", memberId)
    .eq("household_id", context.household.id)
    .maybeSingle();

  if (!target) return { error: "That person is not in this household." };

  const { error } = await context.supabase
    .from("household_members")
    .delete()
    .eq("id", memberId)
    .eq("household_id", context.household.id);

  if (error) return { error: friendlySupabaseError(error.message) };

  revalidatePath("/app", "layout");
  return { success: "Person removed from the household." };
}

export async function updateProfileAction(
  _previousState: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const context = await getActionContext();
  if ("error" in context) return { error: context.error };

  const parsed = childSchema.safeParse({
    displayName: formData.get("displayName"),
    emoji: formData.get("emoji"),
    color: formData.get("color"),
  });

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Check your details." };
  }

  const { error } = await context.supabase.rpc("update_my_profile", {
    p_display_name: parsed.data.displayName,
    p_emoji: parsed.data.emoji,
    p_color: parsed.data.color,
  });

  if (error) return { error: friendlySupabaseError(error.message) };

  revalidatePath("/app", "layout");
  return { success: "Your profile is updated." };
}

export async function signOutAction() {
  if (isSupabaseConfigured()) {
    const supabase = await createClient();
    await supabase.auth.signOut({ scope: "local" });
  }
  redirect("/login");
}
