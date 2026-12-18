import { cache } from "react";
import { redirect } from "next/navigation";
import type { User } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { DEMO_HOUSEHOLD, DEMO_MEMBER, DEMO_MEMBERS, DEMO_USER } from "@/lib/demo";
import type { Household, HouseholdMember } from "@/lib/types";

export const getSupabase = cache(createClient);

export const getOptionalUser = cache(async (): Promise<User | null> => {
  if (!isSupabaseConfigured()) return null;
  const supabase = await getSupabase();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return user ?? null;
});

export const getMembership = cache(async (): Promise<HouseholdMember | null> => {
  const user = await getOptionalUser();
  if (!user) return null;
  const supabase = await getSupabase();
  const { data } = await supabase
    .from("household_members")
    .select("*")
    .eq("user_id", user.id)
    .maybeSingle();
  return (data as HouseholdMember | null) ?? null;
});

export type HouseholdContext = {
  supabase: Awaited<ReturnType<typeof createClient>>;
  user: User;
  member: HouseholdMember;
  household: Household;
  members: HouseholdMember[];
};

export const requireHousehold = cache(async (): Promise<HouseholdContext> => {
  if (!isSupabaseConfigured()) {
    return {
      supabase: null as unknown as HouseholdContext["supabase"],
      user: DEMO_USER,
      member: DEMO_MEMBER,
      household: DEMO_HOUSEHOLD,
      members: DEMO_MEMBERS,
    };
  }

  const user = await getOptionalUser();
  if (!user) redirect("/login");

  const supabase = await getSupabase();
  // One request fetches the signed-in member and their household together;
  // then the household roster loads in parallel with nothing else blocking.
  const { data: row } = await supabase
    .from("household_members")
    .select("*, household:households(*)")
    .eq("user_id", user.id)
    .maybeSingle();
  const memberRow = row as
    | (HouseholdMember & { household: Household | null })
    | null;

  if (!memberRow?.household) redirect("/onboarding");

  const { household, ...member } = memberRow;
  const { data: members } = await supabase
    .from("household_members")
    .select("*")
    .eq("household_id", household.id)
    .order("created_at", { ascending: true });

  return {
    supabase,
    user,
    member: member as HouseholdMember,
    household,
    members: (members ?? []) as HouseholdMember[],
  };
});

export async function requireOnboardingUser() {
  if (!isSupabaseConfigured()) redirect("/setup");
  const user = await getOptionalUser();
  if (!user) redirect("/login");
  const membership = await getMembership();
  if (membership) redirect("/app");
  return user;
}

export function displayNameFor(user: User) {
  const metadataName = user.user_metadata?.full_name;
  if (typeof metadataName === "string" && metadataName.trim()) {
    return metadataName.trim();
  }
  return user.email?.split("@")[0] ?? "Neighbour";
}
