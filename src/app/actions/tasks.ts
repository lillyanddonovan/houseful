"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getActionContext, friendlySupabaseError } from "@/lib/action-context";
import { getHouseholdTask } from "@/lib/data";
import { createClient } from "@/lib/supabase/server";
import {
  canCompleteForMember,
  canCompleteTask,
  canCreateTask,
  canEditTask,
  isAdult,
} from "@/lib/permissions";
import type { ActionState } from "@/lib/types";

const dueDateSchema = z
  .string()
  .trim()
  .optional()
  .transform((value) => (value ? value : null))
  .refine(
    (value) => value === null || /^\d{4}-\d{2}-\d{2}$/.test(value),
    "Choose a valid due date.",
  );

const taskSchema = z.object({
  title: z.string().trim().min(1, "Give the task a name.").max(160),
  notes: z
    .string()
    .trim()
    .max(4000, "Keep notes under 4,000 characters.")
    .optional()
    .transform((value) => (value ? value : null)),
  category: z.enum([
    "cleaning",
    "kitchen",
    "laundry",
    "maintenance",
    "organizing",
    "pets",
    "garden",
    "other",
  ]),
  priority: z.enum(["low", "medium", "high"]),
  points: z.coerce
    .number()
    .int("Points must be a whole number.")
    .min(1, "Points must be at least 1.")
    .max(1000, "Keep points under 1,000."),
  due_date: dueDateSchema,
  status: z.enum(["todo", "in_progress", "done"]),
});

function refreshApp() {
  revalidatePath("/app", "layout");
}

function readAssignees(formData: FormData) {
  return formData
    .getAll("assignees")
    .map((value) => String(value))
    .filter((value) => z.string().uuid().safeParse(value).success);
}

function readTaskForm(formData: FormData) {
  return taskSchema.safeParse({
    title: formData.get("title"),
    notes: formData.get("notes"),
    category: formData.get("category"),
    priority: formData.get("priority"),
    points: formData.get("points"),
    due_date: formData.get("due_date"),
    status: formData.get("status"),
  });
}

type ActionClient = Awaited<ReturnType<typeof createClient>>;

async function validAssigneeIds(
  supabase: ActionClient,
  householdId: string,
  ids: string[],
) {
  if (ids.length === 0) return [] as string[];
  const { data } = await supabase
    .from("household_members")
    .select("id")
    .eq("household_id", householdId)
    .in("id", ids);
  return ((data ?? []) as { id: string }[]).map((row) => row.id);
}

async function replaceAssignees(
  supabase: ActionClient,
  taskId: string,
  householdId: string,
  assigneeIds: string[],
) {
  const ids = await validAssigneeIds(supabase, householdId, assigneeIds);
  await supabase.from("task_assignees").delete().eq("task_id", taskId);
  if (ids.length > 0) {
    await supabase.from("task_assignees").insert(
      ids.map((memberId) => ({
        task_id: taskId,
        member_id: memberId,
      })),
    );
  }
}

export async function createTaskAction(
  _previousState: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const context = await getActionContext();
  if ("error" in context) return { error: context.error };
  if (!canCreateTask(context.member, context.household)) {
    return { error: "You do not have permission to add tasks." };
  }

  const parsed = readTaskForm(formData);
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Check the task." };
  }

  const assigneeIds = readAssignees(formData);
  const { data: task, error } = await context.supabase
    .from("tasks")
    .insert({
      household_id: context.household.id,
      title: parsed.data.title,
      notes: parsed.data.notes,
      category: parsed.data.category,
      priority: parsed.data.priority,
      points: parsed.data.points,
      due_date: parsed.data.due_date,
      status: parsed.data.status,
      created_by: context.user.id,
    })
    .select("id")
    .single();

  if (error) return { error: friendlySupabaseError(error.message) };

  await replaceAssignees(
    context.supabase,
    task.id,
    context.household.id,
    assigneeIds,
  );

  refreshApp();
  return { success: "Task added to the house." };
}

export async function updateTaskAction(
  _previousState: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const context = await getActionContext();
  if ("error" in context) return { error: context.error };

  const taskId = String(formData.get("taskId") ?? "");
  if (!z.string().uuid().safeParse(taskId).success) {
    return { error: "That task could not be found." };
  }

  const task = await getHouseholdTask(
    context.supabase,
    context.household.id,
    taskId,
  );
  if (!task) return { error: "That task could not be found." };
  if (
    !canEditTask(
      context.member,
      context.household,
      task,
      context.user.id,
    )
  ) {
    return { error: "You do not have permission to edit this task." };
  }

  const parsed = readTaskForm(formData);
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Check the task." };
  }

  const isDone = parsed.data.status === "done";
  const { error } = await context.supabase
    .from("tasks")
    .update({
      title: parsed.data.title,
      notes: parsed.data.notes,
      category: parsed.data.category,
      priority: parsed.data.priority,
      points: parsed.data.points,
      due_date: parsed.data.due_date,
      status: parsed.data.status,
      completed_at: isDone
        ? (task.completed_at ?? new Date().toISOString())
        : null,
      completed_by: isDone ? (task.completed_by ?? context.member.id) : null,
    })
    .eq("id", taskId)
    .eq("household_id", context.household.id);

  if (error) return { error: friendlySupabaseError(error.message) };

  await replaceAssignees(
    context.supabase,
    taskId,
    context.household.id,
    readAssignees(formData),
  );

  refreshApp();
  return { success: "Task updated." };
}

export async function deleteTaskAction(
  _previousState: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const context = await getActionContext();
  if ("error" in context) return { error: context.error };

  const taskId = String(formData.get("taskId") ?? "");
  if (!z.string().uuid().safeParse(taskId).success) {
    return { error: "That task could not be found." };
  }

  const task = await getHouseholdTask(
    context.supabase,
    context.household.id,
    taskId,
  );
  if (!task) return { error: "That task could not be found." };
  if (
    !canEditTask(
      context.member,
      context.household,
      task,
      context.user.id,
    )
  ) {
    return { error: "You do not have permission to delete this task." };
  }

  const { error } = await context.supabase
    .from("tasks")
    .delete()
    .eq("id", taskId)
    .eq("household_id", context.household.id);

  if (error) return { error: friendlySupabaseError(error.message) };

  refreshApp();
  return { success: "Task removed." };
}

export async function completeTaskAction(
  taskId: string,
  targetMemberId?: string,
): Promise<ActionState> {
  const context = await getActionContext();
  if ("error" in context) return { error: context.error };

  const task = await getHouseholdTask(
    context.supabase,
    context.household.id,
    taskId,
  );
  if (!task) return { error: "That task could not be found." };
  if (task.status === "done") return { success: "Already done." };
  if (!canCompleteTask(context.member, context.household, task)) {
    return { error: "You do not have permission to complete this task." };
  }

  let target = context.member;
  if (targetMemberId && targetMemberId !== context.member.id) {
    const { data } = await context.supabase
      .from("household_members")
      .select("*")
      .eq("id", targetMemberId)
      .eq("household_id", context.household.id)
      .maybeSingle();

    if (!data) return { error: "That person is not in this household." };
    if (!isAdult(context.member) || data.role !== "child") {
      return { error: "You can only complete chores on behalf of a child." };
    }
    if (!canCompleteForMember(context.member, data, task)) {
      return { error: "That chore is not assigned to them." };
    }
    target = data;
  }

  const { error } = await context.supabase
    .from("tasks")
    .update({
      status: "done",
      completed_at: new Date().toISOString(),
      completed_by: target.id,
    })
    .eq("id", taskId)
    .eq("household_id", context.household.id);

  if (error) return { error: friendlySupabaseError(error.message) };

  refreshApp();
  return {
    success:
      target.id === context.member.id
        ? "Nicely done."
        : `${target.display_name}'s points are in.`,
  };
}

export async function reopenTaskAction(taskId: string): Promise<ActionState> {
  const context = await getActionContext();
  if ("error" in context) return { error: context.error };

  const task = await getHouseholdTask(
    context.supabase,
    context.household.id,
    taskId,
  );
  if (!task) return { error: "That task could not be found." };
  if (
    !canEditTask(
      context.member,
      context.household,
      task,
      context.user.id,
    )
  ) {
    return { error: "You do not have permission to reopen this task." };
  }

  const { error } = await context.supabase
    .from("tasks")
    .update({
      status: "todo",
      completed_at: null,
      completed_by: null,
    })
    .eq("id", taskId)
    .eq("household_id", context.household.id);

  if (error) return { error: friendlySupabaseError(error.message) };

  refreshApp();
  return { success: "Task reopened." };
}
