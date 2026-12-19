import { createClient } from "@/lib/supabase/server";
import { normalizeMemberRole, verifyUser } from "@/lib/auth";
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
  const user = await verifyUser(supabase);

  if (!user) {
    return { error: "Your session has expired. Please sign in again." };
  }

  // One request fetches the member and their household together instead of
  // two sequential round trips on every action.
  const { data: row } = await supabase
    .from("household_members")
    .select("*, household:households(*)")
    .eq("user_id", user.id)
    .maybeSingle();
  const memberRow = row as (HouseholdMember & { household: Household | null }) | null;

  if (!memberRow?.household) {
    return { error: "We could not find your household." };
  }

  const { household, ...member } = memberRow;

  return {
    supabase,
    user,
    member: normalizeMemberRole(member as HouseholdMember),
    household,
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
