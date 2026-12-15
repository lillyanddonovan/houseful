"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getActionContext, friendlySupabaseError } from "@/lib/action-context";
import {
  getHouseholdTasks,
  getHouseholdVacations,
} from "@/lib/data";
import { isAdmin } from "@/lib/permissions";
import { isMissingSchemaError, SCHEMA_UPGRADE_HINT } from "@/lib/schema";
import { createClient } from "@/lib/supabase/server";
import type {
  ActionState,
  HouseholdMember,
  HouseholdVacation,
} from "@/lib/types";
import { planVacation } from "@/lib/vacations";

const dateKey = z
  .string()
  .trim()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Choose a valid date.");

const vacationSchema = z
  .object({
    startsOn: dateKey,
    endsOn: dateKey,
    memberId: z
      .string()
      .trim()
      .optional()
      .transform((value) => (value ? value : null))
      .refine(
        (value) => value === null || z.string().uuid().safeParse(value).success,
        "Choose a person in this household.",
      ),
  })
  .refine((value) => value.endsOn >= value.startsOn, {
    message: "The last day needs to be on or after the first day.",
    path: ["endsOn"],
  });

function refreshVacations() {
  revalidatePath("/app", "layout");
  revalidatePath("/app/settings");
  revalidatePath("/app/calendar");
  revalidatePath("/app/areas");
}

function schemaError(error: { code?: string; message: string }) {
  return isMissingSchemaError(error)
    ? { error: SCHEMA_UPGRADE_HINT }
    : { error: friendlySupabaseError(error.message) };
}

type ActionClient = Awaited<ReturnType<typeof createClient>>;

async function replaceTaskAssignees(
  supabase: ActionClient,
  taskId: string,
  assigneeIds: string[],
) {
  await supabase.from("task_assignees").delete().eq("task_id", taskId);
  if (assigneeIds.length > 0) {
    await supabase.from("task_assignees").insert(
      assigneeIds.map((memberId) => ({ task_id: taskId, member_id: memberId })),
    );
  }
}

export async function createVacationAction(
  _previousState: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const context = await getActionContext();
  if ("error" in context) return { error: context.error };
  if (!isAdmin(context.member)) {
    return { error: "Only an admin can set time away." };
  }

  const parsed = vacationSchema.safeParse({
    startsOn: formData.get("startsOn"),
    endsOn: formData.get("endsOn"),
    memberId: formData.get("memberId"),
  });
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Check the dates." };
  }

  if (parsed.data.memberId) {
    const { data: member } = await context.supabase
      .from("household_members")
      .select("id")
      .eq("id", parsed.data.memberId)
      .eq("household_id", context.household.id)
      .maybeSingle();
    if (!member) return { error: "Choose someone in this household." };
  }

  const { data: saved, error } = await context.supabase
    .from("household_vacations")
    .insert({
      household_id: context.household.id,
      member_id: parsed.data.memberId,
      starts_on: parsed.data.startsOn,
      ends_on: parsed.data.endsOn,
      created_by: context.user.id,
    })
    .select("*")
    .single();

  if (error) return schemaError(error);
  if (!saved) return { error: "Time away could not be saved." };

  const [tasks, vacations, memberRows] = await Promise.all([
    getHouseholdTasks(context.supabase, context.household.id),
    getHouseholdVacations(context.supabase, context.household.id),
    context.supabase
      .from("household_members")
      .select("*")
      .eq("household_id", context.household.id),
  ]);

  const vacation = saved as HouseholdVacation;
  const moves = planVacation(
    vacation,
    tasks,
    (memberRows.data ?? []) as HouseholdMember[],
    vacations,
  );

  const moveResults = await Promise.all(
    moves.map(async (move) => {
      const { error: moveError } = await context.supabase
        .from("tasks")
        .update({ due_date: move.dueDate })
        .eq("id", move.taskId)
        .eq("household_id", context.household.id);

      if (moveError) return false;
      if (move.assigneeIds) {
        await replaceTaskAssignees(
          context.supabase,
          move.taskId,
          move.assigneeIds,
        );
      }
      return true;
    }),
  );
  const moved = moveResults.filter(Boolean).length;
  const blocked = moveResults.length - moved;

  refreshVacations();
  if (blocked > 0) {
    return {
      success: `Time away saved. ${moved} ${moved === 1 ? "job" : "jobs"} moved; ${blocked} could not be moved because of task permissions.`,
    };
  }
  return {
    success:
      moved > 0
        ? `Time away saved. ${moved} ${moved === 1 ? "job" : "jobs"} moved to the first day back.`
        : "Time away saved. Nothing was due in those dates.",
  };
}

export async function deleteVacationAction(
  vacationId: string,
): Promise<ActionState> {
  const context = await getActionContext();
  if ("error" in context) return { error: context.error };
  if (!isAdmin(context.member)) {
    return { error: "Only an admin can change time away." };
  }
  if (!z.string().uuid().safeParse(vacationId).success) {
    return { error: "That time away could not be found." };
  }

  const { error } = await context.supabase
    .from("household_vacations")
    .delete()
    .eq("id", vacationId)
    .eq("household_id", context.household.id);

  if (error) return schemaError(error);

  refreshVacations();
  return { success: "Time away removed." };
}
