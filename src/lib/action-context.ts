import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import type { Household, HouseholdMember } from "@/lib/types";
import type { User } from "@supabase/supabase-js";

type ActionContext = {
  supabase: Awaited<ReturnType<typeof createClient>>;
  user: User;
  member: HouseholdMember;
  household: Household;
};

export async function getActionContext(): Promise<
  { error: string } | ActionContext
> {
  if (!isSupabaseConfigured()) {
    return {
      error:
        "This is a read-only preview. Connect Supabase from the setup page to save changes.",
    };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { error: "Your session has expired. Please sign in again." };
  }

  const { data: member } = await supabase
    .from("household_members")
    .select("*")
    .eq("user_id", user.id)
    .maybeSingle();

  if (!member) {
    return { error: "We could not find your household." };
  }

  const { data: household } = await supabase
    .from("households")
    .select("*")
    .eq("id", member.household_id)
    .maybeSingle();

  if (!household) {
    return { error: "We could not find your household." };
  }

  return {
    supabase,
    user,
    member: member as HouseholdMember,
    household: household as Household,
  };
}

export function friendlySupabaseError(message: string) {
  const lower = message.toLowerCase();
  if (lower.includes("already belong")) {
    return "You already belong to a household.";
  }
  if (lower.includes("invite code")) {
    return "That invite code does not match a household.";
  }
  if (lower.includes("row-level security")) {
    return "You do not have permission to do that.";
  }
  if (lower.includes("duplicate key")) {
    return "That has already been added.";
  }
  return message;
}
