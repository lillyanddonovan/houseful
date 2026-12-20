import { cache } from "react";
import { redirect } from "next/navigation";
import type { User } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { DEMO_HOUSEHOLD, DEMO_MEMBER, DEMO_MEMBERS, DEMO_USER } from "@/lib/demo";
import type { Household, HouseholdMember } from "@/lib/types";

export const getSupabase = cache(createClient);

/**
 * Legacy rows from before the admin role rename may still say "owner" if a
 * database migration has not been applied yet. Treat them as admins in the app
 * so settings and permissions keep working instead of crashing on unknown role
 * metadata.
 */
export function normalizeMemberRole<T extends { role: string }>(member: T): T {
  if (member.role !== "owner") return member;
  return { ...member, role: "admin" };
}

/**
 * Verifies the signed-in user. getClaims() can check asymmetric JWTs locally
 * and falls back to Supabase Auth validation when a project still uses a
 * shared JWT secret, avoiding an Auth round trip on projects with signing
 * keys enabled.
 */
export async function verifyUser(
  supabase: Awaited<ReturnType<typeof createClient>>,
): Promise<User | null> {
  try {
    const { data, error } = await supabase.auth.getClaims();
    const claims = data?.claims as Record<string, unknown> | undefined;
    if (!error && claims && typeof claims.sub === "string") {
      return {
        id: claims.sub,
        email: typeof claims.email === "string" ? claims.email : undefined,
        aud: typeof claims.aud === "string" ? claims.aud : undefined,
        user_metadata: (claims.user_metadata as User["user_metadata"]) ?? {},
        app_metadata: (claims.app_metadata as User["app_metadata"]) ?? {},
        created_at:
          typeof claims.iat === "number"
            ? new Date(claims.iat * 1000).toISOString()
            : "",
      } as User;
    }
  } catch {
    // Fall back to the Auth server below.
  }
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return user ?? null;
}

export const getOptionalUser = cache(async (): Promise<User | null> => {
  if (!isSupabaseConfigured()) return null;
  const supabase = await getSupabase();
  return verifyUser(supabase);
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
  return data ? normalizeMemberRole(data as HouseholdMember) : null;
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
  // One request fetches the signed-in member, their household and the whole
  // roster together instead of waiting for two sequential database round trips.
  const { data: row } = await supabase
    .from("household_members")
    .select("*, household:households(*, members:household_members(*))")
    .eq("user_id", user.id)
    .maybeSingle();
  const memberRow = row as
    | (HouseholdMember & {
        household:
          | (Household & { members?: HouseholdMember[] | null })
          | null;
      })
    | null;

  if (!memberRow?.household) redirect("/onboarding");

  const { members: memberRows, ...household } = memberRow.household;
  const member = { ...memberRow } as HouseholdMember;
  delete (member as { household?: unknown }).household;

  return {
    supabase,
    user,
    member: normalizeMemberRole(member),
    household,
    members: ((memberRows ?? []) as HouseholdMember[])
      .sort((a, b) => a.created_at.localeCompare(b.created_at))
      .map(normalizeMemberRole),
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
