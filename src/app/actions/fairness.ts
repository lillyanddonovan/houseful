"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { friendlySupabaseError, getActionContext } from "@/lib/action-context";
import { isAdmin, isAdult } from "@/lib/permissions";
import { isMissingSchemaError, SCHEMA_UPGRADE_HINT } from "@/lib/schema";
import type { ActionState } from "@/lib/types";
// A stable period key keeps the check-in as a one-time (redoable) signal,
// not a recurring weekly prompt.
const CHECKIN_PERIOD_KEY = "current";

const shareSchema = z.object({
  memberId: z.string().uuid(),
  share: z
    .string()
    .trim()
    .transform((value) => (value === "" ? null : Number(value)))
    .refine(
      (value) => value === null || (Number.isInteger(value) && value >= 0 && value <= 100),
      "Use a whole number from 0 to 100.",
    ),
});

function schemaError(error: { code?: string; message: string }) {
  return isMissingSchemaError(error)
    ? { error: SCHEMA_UPGRADE_HINT }
    : { error: friendlySupabaseError(error.message) };
}

export async function saveAgreedSplitAction(
  _previousState: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const context = await getActionContext();
  if ("error" in context) return { error: context.error };
  if (!isAdmin(context.member)) {
    return { error: "Only a household admin can set the agreed split." };
  }

  const memberIds = formData.getAll("memberId").map(String);
  const entries = memberIds.map((memberId) =>
    shareSchema.safeParse({
      memberId,
      share: formData.get(`share_${memberId}`) ?? "",
    }),
  );

  for (const entry of entries) {
    if (!entry.success) {
      return { error: entry.error.issues[0]?.message ?? "Check the shares." };
    }
  }

  const values = entries.map((entry) => entry.data as { memberId: string; share: number | null });
  const setValues = values.filter((v) => v.share !== null);

  // Validate only adult/admin/owner members of this household.
  const { data: members } = await context.supabase
    .from("household_members")
    .select("id, role")
    .eq("household_id", context.household.id);
  const adultIds = new Set(
    (members ?? [])
      .filter((m) => ["owner", "admin", "adult"].includes(m.role))
      .map((m) => m.id),
  );

  for (const value of values) {
    if (!adultIds.has(value.memberId)) {
      return { error: "Agreed shares can only be set for adults in this household." };
    }
  }

  if (setValues.length > 0) {
    const total = setValues.reduce((sum, v) => sum + (v.share ?? 0), 0);
    // If someone is setting shares, require all adults to be included and total 100.
    const allAdultsSet = [...adultIds].every((id) =>
      values.some((v) => v.memberId === id && v.share !== null),
    );
    if (!allAdultsSet) {
      return { error: "Set a share for each adult, or clear them all to remove the agreed split." };
    }
    if (total !== 100) {
      return { error: `The shares need to add up to 100%. Right now they add up to ${total}%.` };
    }
  }

  const results = await Promise.all(
    values.map(async (value) => {
      const { error } = await context.supabase
        .from("household_members")
        .update({ agreed_share_pct: value.share })
        .eq("id", value.memberId)
        .eq("household_id", context.household.id);
      return error ? schemaError(error) : null;
    }),
  );
  const failed = results.find(Boolean);
  if (failed) return failed;

  revalidatePath("/app", "layout");
  revalidatePath("/app/settings");
  revalidatePath("/app/insights");
  return {
    success:
      setValues.length > 0
        ? "Agreed split saved. You can adjust it any time."
        : "Agreed split cleared.",
  };
}

export async function submitPerceivedSplitAction(
  _previousState: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const context = await getActionContext();
  if ("error" in context) return { error: context.error };
  if (!isAdult(context.member)) {
    return { error: "Only adults can submit a fairness check-in." };
  }

  const memberIds = formData.getAll("memberId").map(String);
  if (memberIds.length === 0) {
    return { error: "No household members to check in about." };
  }

  const { data: members } = await context.supabase
    .from("household_members")
    .select("id, role")
    .eq("household_id", context.household.id);
  const adultIds = new Set(
    (members ?? [])
      .filter((m) => ["owner", "admin", "adult"].includes(m.role))
      .map((m) => m.id),
  );
  if (memberIds.length !== adultIds.size || memberIds.some((id) => !adultIds.has(id))) {
    return { error: "Check-in must include each adult in the household." };
  }

  const perceived: Record<string, number> = {};
  let total = 0;
  for (const memberId of memberIds) {
    const raw = formData.get(`perceived_${memberId}`);
    const value = Number(raw);
    if (!Number.isInteger(value) || value < 0 || value > 100) {
      return { error: "Use whole numbers from 0 to 100 for each person." };
    }
    perceived[memberId] = value;
    total += value;
  }

  if (total !== 100) {
    return { error: `Your check-in needs to add up to 100%. Right now it adds up to ${total}%.` };
  }

  const { error } = await context.supabase.from("fairness_checkins").upsert(
    {
      household_id: context.household.id,
      member_id: context.member.id,
      period_key: CHECKIN_PERIOD_KEY,
      perceived,
    },
    { onConflict: "household_id,member_id,period_key" },
  );

  if (error) return schemaError(error);

  revalidatePath("/app", "layout");
  revalidatePath("/app/insights");
  return { success: "Check-in saved. You'll see everyone's view once all adults have checked in." };
}
