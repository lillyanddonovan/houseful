"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { z } from "zod";
import { getActionContext, friendlySupabaseError } from "@/lib/action-context";
import { recordEvent } from "@/lib/analytics";
import { getOptionalUser, getSupabase, normalizeMemberRole } from "@/lib/auth";
import { completionTimestampError } from "@/lib/completion-date";
import { getHouseholdTask, getTaskById } from "@/lib/data";
import { memberFeedMode } from "@/lib/feed";
import { getViewerTimeZone } from "@/lib/request-time-zone";
import { safeReturnTo } from "@/lib/return-to";
import { todayKeyInTimeZone } from "@/lib/time-zone";
import { createClient } from "@/lib/supabase/server";
import {
  canCompleteForMember,
  canCompleteTask,
  canCreateTask,
  canEditTask,
  isAdult,
} from "@/lib/permissions";
import type {
  ActionState,
  Household,
  HouseholdMember,
} from "@/lib/types";
import { isMissingScheduleColumn } from "@/lib/schema";
import {
  addDays,
  canSkipTask,
  composeTaskNotes,
  dependencyIds,
  fixedDayCommitmentLabel,
  formatDate,
  frequencyDays,
  isFixedDayTask,
  nextScheduledDate,
  nextTaskDueKey,
  seasonMonths,
  shareToFeed,
  skippedDueDateKey,
  snoozedUntil,
  toDateKey,
} from "@/lib/utils";

function withoutSetDays(payload: Record<string, unknown>) {
  const fallback = { ...payload };
  delete fallback.frequency_weekday;
  delete fallback.frequency_monthday;
  return fallback;
}

const dueDateSchema = z
  .string()
  .trim()
  .optional()
  .transform((value) => (value ? value : null))
  .refine(
    (value) => value === null || /^\d{4}-\d{2}-\d{2}$/.test(value),
    "Choose a valid due date.",
  );

function nullableInt(min: number, max: number) {
  return z.preprocess(
    (value) => (value === "" || value === null || value === undefined ? null : value),
    z.coerce
      .number()
      .int("Use a whole number.")
      .min(min, `Choose at least ${min}.`)
      .max(max, `Keep it under ${max}.`)
      .nullable(),
  );
}

const nullableUuid = z.preprocess(
  (value) => (value === "" || value === null || value === undefined ? null : value),
  z.string().uuid().nullable(),
);

const nullableFrequencyUnit = z.preprocess(
  (value) => (value === "" || value === null || value === undefined ? null : value),
  z.enum(["day", "week", "month", "year"]).nullable(),
);

const taskSchema = z
  .object({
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
    // Priority is kept for older rows, but the app derives urgency from rhythm.
    priority: z.enum(["low", "medium", "high"]).default("medium"),
    points: z.coerce
      .number()
      .int("Points must be a whole number.")
      .min(1, "Points must be at least 1.")
      .max(1000, "Keep points under 1,000."),
    duration_minutes: nullableInt(1, 1440),
    frequency_interval: nullableInt(1, 365),
    frequency_unit: nullableFrequencyUnit,
    frequency_weekday: nullableInt(0, 6),
    frequency_monthday: nullableInt(1, 31),
    room_id: nullableUuid,
    due_date: dueDateSchema,
    status: z.enum(["todo", "in_progress", "done"]),
  })
  .superRefine((value, ctx) => {
    if ((value.frequency_interval === null) !== (value.frequency_unit === null)) {
      ctx.addIssue({
        code: "custom",
        message: "Choose both how often and the unit for a repeating task.",
        path: ["frequency_interval"],
      });
    }
    if (
      (value.frequency_weekday !== null || value.frequency_monthday !== null) &&
      (value.frequency_interval === null || value.frequency_unit === null)
    ) {
      ctx.addIssue({
        code: "custom",
        message: "Choose how often this repeats before picking a set day.",
        path: ["frequency_weekday"],
      });
    }
  });

function refreshApp() {
  revalidatePath("/app", "layout");
}

function redirectAfterForm(formData: FormData) {
  const raw = formData.get("returnTo");
  if (typeof raw !== "string" || !raw) return;
  const target = safeReturnTo(raw, "");
  if (target) redirect(target);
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
    priority: formData.get("priority") || "medium",
    points: formData.get("points"),
    duration_minutes: formData.get("duration_minutes"),
    frequency_interval: formData.get("frequency_interval"),
    frequency_unit: formData.get("frequency_unit"),
    frequency_weekday: formData.get("frequency_weekday"),
    frequency_monthday: formData.get("frequency_monthday"),
    room_id: formData.get("room_id"),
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

async function roomBelongsToHousehold(
  supabase: ActionClient,
  householdId: string,
  roomId: string | null,
) {
  if (!roomId) return true;
  const { data } = await supabase
    .from("rooms")
    .select("id")
    .eq("id", roomId)
    .eq("household_id", householdId)
    .maybeSingle();
  return Boolean(data);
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

  if (
    !(await roomBelongsToHousehold(
      context.supabase,
      context.household.id,
      parsed.data.room_id,
    ))
  ) {
    return { error: "Choose an area from this house." };
  }

  const assigneeIds = readAssignees(formData);
  const initialDue =
    parsed.data.due_date ??
    nextScheduledDate(
      new Date(),
      parsed.data.frequency_weekday,
      parsed.data.frequency_monthday,
      true,
    );
  const payload = {
    household_id: context.household.id,
    room_id: parsed.data.room_id,
    title: parsed.data.title,
    notes: parsed.data.notes,
    category: parsed.data.category,
    priority: parsed.data.priority,
    points: parsed.data.points,
    duration_minutes: parsed.data.duration_minutes,
    frequency_interval: parsed.data.frequency_interval,
    frequency_unit: parsed.data.frequency_unit,
    frequency_weekday: parsed.data.frequency_weekday,
    frequency_monthday: parsed.data.frequency_monthday,
    due_date: initialDue,
    status: parsed.data.status,
    created_by: context.user.id,
  };

  let scheduleSaved = true;
  let { data: task, error } = await context.supabase
    .from("tasks")
    .insert(payload)
    .select("id")
    .single();

  // Set days need the newest columns. Keep adding jobs working while the
  // migration is waiting to be run, and tell the person what is missing.
  if (error && isMissingScheduleColumn(error)) {
    scheduleSaved = false;
    const fallback = withoutSetDays(payload);
    ({ data: task, error } = await context.supabase
      .from("tasks")
      .insert(fallback)
      .select("id")
      .single());
  }

  if (error) return { error: friendlySupabaseError(error.message) };
  if (!task) return { error: "The task could not be saved just now." };

  await replaceAssignees(
    context.supabase,
    task.id,
    context.household.id,
    assigneeIds,
  );

  refreshApp();
  redirectAfterForm(formData);
  return {
    success: scheduleSaved
      ? "Task added to the house."
      : "Task added. Set days will start working once the latest database update is applied.",
  };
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

  if (
    !(await roomBelongsToHousehold(
      context.supabase,
      context.household.id,
      parsed.data.room_id,
    ))
  ) {
    return { error: "Choose an area from this house." };
  }

  const isDone = parsed.data.status === "done";
  const wasDone = task.status === "done";
  const now = new Date().toISOString();
  const initialDue =
    parsed.data.due_date ??
    nextScheduledDate(
      new Date(),
      parsed.data.frequency_weekday,
      parsed.data.frequency_monthday,
      true,
    );
  const payload = {
    room_id: parsed.data.room_id,
    title: parsed.data.title,
    notes: parsed.data.notes,
    category: parsed.data.category,
    priority: parsed.data.priority,
    points: parsed.data.points,
    duration_minutes: parsed.data.duration_minutes,
    frequency_interval: parsed.data.frequency_interval,
    frequency_unit: parsed.data.frequency_unit,
    frequency_weekday: parsed.data.frequency_weekday,
    frequency_monthday: parsed.data.frequency_monthday,
    due_date: initialDue,
    status: parsed.data.status,
    completed_at: isDone ? (task.completed_at ?? now) : null,
    completed_by: isDone ? (task.completed_by ?? context.member.id) : null,
    last_completed_at: isDone
      ? (task.last_completed_at ?? now)
      : wasDone
        ? null
        : task.last_completed_at,
  };

  let scheduleSaved = true;
  let { data: updatedTask, error } = await context.supabase
    .from("tasks")
    .update(payload)
    .eq("id", taskId)
    .eq("household_id", context.household.id)
    .select("id")
    .maybeSingle();

  if (error && isMissingScheduleColumn(error)) {
    scheduleSaved = false;
    const fallback = withoutSetDays(payload);
    ({ data: updatedTask, error } = await context.supabase
      .from("tasks")
      .update(fallback)
      .eq("id", taskId)
      .eq("household_id", context.household.id)
      .select("id")
      .maybeSingle());
  }

  if (error) return { error: friendlySupabaseError(error.message) };
  if (!updatedTask) {
    return { error: "You do not have permission to edit this task." };
  }

  await replaceAssignees(
    context.supabase,
    taskId,
    context.household.id,
    readAssignees(formData),
  );

  // Turning sharing off also takes an existing win off the feed. The delete is
  // best-effort: a member who cannot remove it still keeps the job private on
  // every future completion.
  if (!shareToFeed(parsed.data.notes)) {
    await context.supabase
      .from("feed_posts")
      .delete()
      .eq("household_id", context.household.id)
      .eq("task_id", taskId)
      .eq("kind", "share");
  }

  refreshApp();
  redirectAfterForm(formData);
  return {
    success: scheduleSaved
      ? "Task updated."
      : "Task updated. Set days will start working once the latest database update is applied.",
  };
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

  const { data: deleted, error } = await context.supabase
    .from("tasks")
    .delete()
    .eq("id", taskId)
    .eq("household_id", context.household.id)
    .select("id")
    .maybeSingle();

  if (error) return { error: friendlySupabaseError(error.message) };
  if (!deleted) {
    return { error: "You do not have permission to remove this task." };
  }

  refreshApp();
  return { success: "Task removed." };
}

export async function rescheduleTaskAction(
  taskId: string,
  dateKey: string | null,
): Promise<ActionState> {
  const context = await getActionContext();
  if ("error" in context) return { error: context.error };

  if (!z.string().uuid().safeParse(taskId).success) {
    return { error: "That task could not be found." };
  }
  const parsedDate =
    dateKey === null
      ? ({ success: true as const, data: null })
      : dueDateSchema.safeParse(dateKey);
  if (!parsedDate.success) {
    return { error: "Choose a day inside this week." };
  }

  const task = await getHouseholdTask(
    context.supabase,
    context.household.id,
    taskId,
  );
  if (!task) return { error: "That task could not be found." };
  if (task.status === "done") {
    return { error: "That task is already finished." };
  }
  if (
    !canEditTask(context.member, context.household, task, context.user.id)
  ) {
    return { error: "You do not have permission to move this task." };
  }
  // Fixed-day commitments stay tied to their required day instead of being
  // dragged around the list. They remain on Today's list when missed until
  // someone completes that occurrence.
  if (isFixedDayTask(task) && parsedDate.data !== task.due_date) {
    const commitment = fixedDayCommitmentLabel(task);
    return {
      error: `${commitment ?? "This task is fixed to a day"}. Complete it and the next one will land on the same day.`,
    };
  }

  const { data: moved, error } = await context.supabase
    .from("tasks")
    .update({ due_date: parsedDate.data })
    .eq("id", taskId)
    .eq("household_id", context.household.id)
    .select("id")
    .maybeSingle();

  if (error) return { error: friendlySupabaseError(error.message) };
  if (!moved) {
    return { error: "You do not have permission to move this task." };
  }

  refreshApp();
  return { success: "Moved." };
}

export async function skipTaskAction(taskId: string): Promise<ActionState> {
  const context = await getActionContext();
  if ("error" in context) return { error: context.error };

  if (!z.string().uuid().safeParse(taskId).success) {
    return { error: "That task could not be found." };
  }

  const task = await getHouseholdTask(
    context.supabase,
    context.household.id,
    taskId,
  );
  if (!task) return { error: "That task could not be found." };
  if (task.status === "done") {
    return { error: "That task is already finished." };
  }
  if (
    !canEditTask(context.member, context.household, task, context.user.id)
  ) {
    return { error: "You do not have permission to skip this task." };
  }
  if (!canSkipTask(task)) {
    return { error: "One-off tasks don’t have a repeat rhythm to skip." };
  }

  const timeZone = await getViewerTimeZone();
  const nextDue = skippedDueDateKey(
    task,
    todayKeyInTimeZone(new Date(), timeZone),
  );
  if (!nextDue) {
    return { error: "This task does not have a rhythm to skip." };
  }

  const notes = snoozedUntil(task.notes)
    ? composeTaskNotes(task.notes, {
        seasonMonths: seasonMonths(task.notes),
        snoozedUntil: null,
        shareToFeed: shareToFeed(task.notes),
        dependsOn: dependencyIds(task.notes),
      })
    : task.notes;

  const { data: skipped, error } = await context.supabase
    .from("tasks")
    .update({ due_date: nextDue, notes })
    .eq("id", taskId)
    .eq("household_id", context.household.id)
    .select("id")
    .maybeSingle();

  if (error) return { error: friendlySupabaseError(error.message) };
  if (!skipped) {
    return { error: "You do not have permission to skip this task." };
  }

  refreshApp();
  return {
    success: `Skipped to ${formatDate(nextDue, {
      weekday: "short",
      day: "numeric",
      month: "short",
    })}.`,
  };
}

export async function snoozeTaskAction(
  taskId: string,
): Promise<ActionState> {
  const context = await getActionContext();
  if ("error" in context) return { error: context.error };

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
    !canEditTask(context.member, context.household, task, context.user.id)
  ) {
    return { error: "You do not have permission to snooze this task." };
  }

  const cycle = frequencyDays(task.frequency_interval, task.frequency_unit) ?? 7;
  const until = toDateKey(addDays(new Date(), Math.max(1, Math.round(cycle))));
  const notes = composeTaskNotes(task.notes, {
    seasonMonths: seasonMonths(task.notes),
    snoozedUntil: until,
    shareToFeed: shareToFeed(task.notes),
    dependsOn: dependencyIds(task.notes),
  });

  const { error } = await context.supabase
    .from("tasks")
    .update({ notes })
    .eq("id", taskId)
    .eq("household_id", context.household.id);

  if (error) return { error: friendlySupabaseError(error.message) };

  refreshApp();
  return { success: "Snoozed for one cycle. It will come back on its own." };
}

export async function unsnoozeTaskAction(
  taskId: string,
): Promise<ActionState> {
  const context = await getActionContext();
  if ("error" in context) return { error: context.error };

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
    !canEditTask(context.member, context.household, task, context.user.id)
  ) {
    return { error: "You do not have permission to change this task." };
  }

  const notes = composeTaskNotes(task.notes, {
    seasonMonths: seasonMonths(task.notes),
    snoozedUntil: null,
    shareToFeed: shareToFeed(task.notes),
    dependsOn: dependencyIds(task.notes),
  });

  const { error } = await context.supabase
    .from("tasks")
    .update({ notes })
    .eq("id", taskId)
    .eq("household_id", context.household.id);

  if (error) return { error: friendlySupabaseError(error.message) };

  refreshApp();
  return { success: "Back on the rhythm." };
}

function safeCompletionReturnTo(value: FormDataEntryValue | null) {
  const raw = typeof value === "string" ? value : "/app";
  return raw.startsWith("/app") && !raw.startsWith("//") ? raw : "/app";
}

/**
 * Progressive-enhancement form action for checking a task off when client
 * JavaScript isn't available. React posts to the current page and receives the
 * freshly rendered page back in the same round trip, avoiding the old
 * route-handler redirect + full reload.
 */
export async function completeTaskFormAction(formData: FormData) {
  const taskId = String(formData.get("taskId") ?? "");
  const memberId = String(formData.get("memberId") ?? "");
  const returnTo = safeCompletionReturnTo(formData.get("returnTo"));
  const cookieStore = await cookies();
  const sharedDevice =
    cookieStore.get("houseful_shared_device_mode")?.value === "on";

  if (!taskId) redirect(returnTo);
  if (!memberId && sharedDevice) {
    redirect(
      `/app/complete/${encodeURIComponent(taskId)}?returnTo=${encodeURIComponent(returnTo)}`,
    );
  }

  const rawCompletedAt = formData.get("completedAt");
  const completedAt =
    typeof rawCompletedAt === "string" && rawCompletedAt
      ? rawCompletedAt
      : undefined;
  const result = await completeTaskAction(
    taskId,
    memberId || undefined,
    memberId ? sharedDevice : false,
    completedAt,
  );
  if (result?.error) {
    const separator = returnTo.includes("?") ? "&" : "?";
    redirect(
      `${returnTo}${separator}completionError=${encodeURIComponent(result.error)}`,
    );
  }
}

export async function completeTaskAction(
  taskId: string,
  targetMemberId?: string,
  sharedDevice = false,
  completedAt?: string,
): Promise<ActionState> {
  const user = await getOptionalUser();
  if (!user) {
    return { error: "Your session has expired. Please sign in again." };
  }
  const completionError = completionTimestampError(completedAt);
  if (completionError) return { error: completionError };
  const supabase = await getSupabase();

  const [memberResult, task, targetResult] = await Promise.all([
    supabase
      .from("household_members")
      .select("*, household:households(*)")
      .eq("user_id", user.id)
      .maybeSingle(),
    getTaskById(supabase, taskId),
    targetMemberId
      ? supabase
          .from("household_members")
          .select("*")
          .eq("id", targetMemberId)
          .maybeSingle()
      : Promise.resolve({ data: null }),
  ]);

  const memberRow = memberResult.data as
    | (HouseholdMember & { household: Household | null })
    | null;
  if (!memberRow?.household) {
    return { error: "We could not find your household." };
  }
  const { household, ...memberRowData } = memberRow;
  const member = normalizeMemberRole(memberRowData as HouseholdMember);

  if (!task || task.household_id !== household.id) {
    return { error: "That task could not be found." };
  }
  if (task.status === "done") return { success: "Already done." };
  const sharedDeviceAdult = sharedDevice && isAdult(member);
  if (!sharedDeviceAdult && !canCompleteTask(member, household, task)) {
    return { error: "You do not have permission to complete this task." };
  }

  const dependencyTaskIds = dependencyIds(task.notes).filter(
    (id) => z.string().uuid().safeParse(id).success,
  );
  if (dependencyTaskIds.length > 0) {
    const { data: dependencyRows } = await supabase
      .from("tasks")
      .select("id, title, status")
      .eq("household_id", household.id)
      .in("id", dependencyTaskIds);
    const blocking = (
      (dependencyRows ?? []) as { id: string; title: string; status: string }[]
    ).filter((row) => row.status !== "done");
    if (blocking.length > 0) {
      return { error: `Finish ${blocking[0].title} first.` };
    }
  }

  // `target` is the member credited for this completion. Normally that is the
  // signed-in member who actually finished the task, including when finishing
  // someone else's responsibility from All Household Tasks. `targetMemberId`
  // is for the Kids' corner on-behalf-of-child flow, or any household member
  // when shared device mode is enabled on this device.
  let target = member;
  if (targetMemberId && targetMemberId !== member.id) {
    const data = targetResult.data as HouseholdMember | null;
    if (!data || data.household_id !== household.id) {
      return { error: "That person is not in this household." };
    }
    if (!isAdult(member)) {
      return {
        error: sharedDevice
          ? "Only adults can choose who completed a task on this device."
          : "You can only complete chores on behalf of a child.",
      };
    }
    if (!sharedDevice) {
      if (data.role !== "child") {
        return { error: "You can only complete chores on behalf of a child." };
      }
      if (!canCompleteForMember(member, data, task)) {
        return { error: "That chore is not assigned to them." };
      }
    }
    target = normalizeMemberRole(data);
  }

  const now = completedAt
    ? new Date(completedAt).toISOString()
    : new Date().toISOString();
  const { data: completed, error } = await supabase
    .from("tasks")
    .update({
      status: "done",
      completed_at: now,
      completed_by: target.id,
      last_completed_at: now,
    })
    .eq("id", taskId)
    .eq("household_id", household.id)
    .select("id")
    .maybeSingle();

  if (error) return { error: friendlySupabaseError(error.message) };
  if (!completed) {
    return { error: "You do not have permission to complete this task." };
  }

  const cycle = frequencyDays(task.frequency_interval, task.frequency_unit);
  const recurring =
    Boolean(cycle) ||
    task.frequency_weekday !== null ||
    task.frequency_monthday !== null;

  // Recurring safety net, feed posting and activation analytics all run after
  // the response is sent so none of them hold up the check-off.
  after(async () => {
    const nextOccurrenceTask = (async () => {
      if (!recurring) return;
      try {
        const { data: recent } = await supabase
          .from("tasks")
          .select("id")
          .eq("household_id", household.id)
          .eq("title", task.title)
          .eq("status", "todo")
          .gte(
            "created_at",
            new Date(Date.now() - 60_000).toISOString(),
          )
          .limit(1);

        if (!recent || recent.length === 0) {
          const nextDue = nextTaskDueKey(task, new Date());
          const spawnPayload = {
            household_id: household.id,
            room_id: task.room_id,
            title: task.title,
            notes: composeTaskNotes(task.notes, {
              seasonMonths: seasonMonths(task.notes),
              shareToFeed: shareToFeed(task.notes),
              dependsOn: dependencyIds(task.notes),
            }),
            category: task.category,
            priority: task.priority,
            points: task.points,
            duration_minutes: task.duration_minutes,
            frequency_interval: task.frequency_interval,
            frequency_unit: task.frequency_unit,
            frequency_weekday: task.frequency_weekday ?? null,
            frequency_monthday: task.frequency_monthday ?? null,
            due_date: nextDue,
            status: "todo",
            created_by: user.id,
            last_completed_at: now,
          };

          let { data: next, error: spawnError } = await supabase
            .from("tasks")
            .insert(spawnPayload)
            .select("id")
            .single();

          if (spawnError && isMissingScheduleColumn(spawnError)) {
            const fallback = withoutSetDays(spawnPayload);
            ({ data: next, error: spawnError } = await supabase
              .from("tasks")
              .insert(fallback)
              .select("id")
              .single());
          }

          if (!spawnError && next) {
            await replaceAssignees(
              supabase,
              next.id,
              household.id,
              task.assignees.map((assignee) => assignee.id),
            );
          }
        }
      } catch {
        // The database trigger normally spawns the next occurrence.
      }
    })();

    const feedMode = memberFeedMode(target, household);
    const feedTask =
      feedMode === "items" && shareToFeed(task.notes)
        ? (async () => {
            try {
              const { data: existing } = await supabase
                .from("feed_posts")
                .select("id")
                .eq("household_id", household.id)
                .eq("task_id", taskId)
                .eq("kind", "share")
                .maybeSingle();
              if (!existing) {
                await supabase.from("feed_posts").insert({
                  household_id: household.id,
                  // The person whose finished job this is gets the credit.
                  member_id: target.id,
                  kind: "share",
                  title: `${target.display_name} finished ${task.title}`,
                  body: task.room
                    ? `${task.room.emoji} ${task.room.name} · ${task.points} pts`
                    : `${task.points} pts`,
                  task_id: task.id,
                  created_by: null,
                  created_at: now,
                });
              }
            } catch {
              // Feed is optional.
            }
          })()
        : Promise.resolve();

    const analyticsTask = (async () => {
      try {
        const { count: doneCount } = await supabase
          .from("tasks")
          .select("id", { count: "exact", head: true })
          .eq("household_id", household.id)
          .eq("status", "done");

        await recordEvent({ supabase, household, member }, "task_completed", {
          task_id: task.id,
          room_id: task.room_id,
          points: task.points,
          recurring,
          on_behalf: target.id !== member.id,
        });
        if ((doneCount ?? 0) === 1) {
          await recordEvent({ supabase, household, member }, "first_task_completed", {
            task_id: task.id,
          });
        }
        if ((doneCount ?? 0) === 3) {
          await recordEvent({ supabase, household, member }, "third_task_completed", {
            task_id: task.id,
          });
        }
      } catch {
        // Analytics is best-effort.
      }
    })();

    await Promise.all([nextOccurrenceTask, feedTask, analyticsTask]);
  });

  refreshApp();
  return {
    success:
      target.id === member.id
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

  const { data: reopened, error } = await context.supabase
    .from("tasks")
    .update({
      status: "todo",
      completed_at: null,
      completed_by: null,
      last_completed_at: null,
    })
    .eq("id", taskId)
    .eq("household_id", context.household.id)
    .select("id")
    .maybeSingle();

  if (error) return { error: friendlySupabaseError(error.message) };
  if (!reopened) {
    return { error: "You do not have permission to reopen this task." };
  }

  refreshApp();
  return { success: "Task reopened." };
}
