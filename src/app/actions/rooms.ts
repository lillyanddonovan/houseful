"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { friendlySupabaseError, getActionContext } from "@/lib/action-context";
import { recordEventAfter } from "@/lib/analytics-after";
import { canCreateTask, isAdmin } from "@/lib/permissions";
import { getViewerTimeZone } from "@/lib/request-time-zone";
import { dateKeyInTimeZone } from "@/lib/time-zone";
import { isMissingSchemaError } from "@/lib/schema";
import { rolloutDueDates } from "@/lib/rollout";
import { parseDateOnly } from "@/lib/utils";
import type { RolloutCandidate } from "@/lib/rollout";
import type {
  ActionState,
  RoomSetupPayload,
  RoomSetupRoomInput,
  RoomSetupTaskInput,
} from "@/lib/types";

const emojiSchema = z.string().trim().max(12).default("🏠");
const roomNameSchema = z
  .string()
  .trim()
  .min(1, "Give the area a name.")
  .max(60, "Keep area names under 60 characters.");

function nullableInt(min: number, max: number) {
  return z
    .number()
    .int()
    .min(min)
    .max(max)
    .nullable();
}

const setupTaskSchema = z.object({
  taskId: z.string().uuid().optional(),
  title: z.string().trim().min(1, "Give the task a name.").max(160),
  notes: z
    .string()
    .trim()
    .max(4000)
    .nullish()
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
  points: z.number().int().min(1).max(1000),
  durationMinutes: nullableInt(1, 1440),
  frequencyInterval: nullableInt(1, 365),
  frequencyUnit: z.enum(["day", "week", "month", "year"]).nullable(),
  stage: z.union([z.literal(1), z.literal(2), z.literal(3)]).default(1),
  assigneeIds: z.array(z.string().uuid()).max(30).default([]),
  lastCompletedAt: z.string().datetime({ offset: true }).nullish(),
});

const setupRoomSchema = z.object({
  roomId: z.string().uuid().optional(),
  name: roomNameSchema,
  emoji: emojiSchema,
  suggestionKey: z
    .string()
    .trim()
    .max(80)
    .nullish()
    .transform((value) => (value ? value : null)),
  tasks: z.array(setupTaskSchema).max(80),
});

function isMissingSuggestionKeyColumn(error: { code?: string; message: string }) {
  return (
    isMissingSchemaError(error) &&
    /suggestion_key|column/i.test(error.message)
  );
}

const setupPayloadSchema = z.object({
  rooms: z.array(setupRoomSchema).min(1, "Choose at least one area.").max(30),
  removedTaskIds: z.array(z.string().uuid()).max(250).optional().default([]),
});

const suggestedTaskSchema = z.object({
  roomId: z.string().uuid(),
  title: z.string().trim().min(1).max(160),
  notes: z
    .string()
    .trim()
    .max(4000)
    .nullish()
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
  points: z.number().int().min(1).max(1000),
  durationMinutes: nullableInt(1, 1440),
  frequencyInterval: nullableInt(1, 365),
  frequencyUnit: z.enum(["day", "week", "month", "year"]).nullable(),
});

function refreshApp() {
  revalidatePath("/app", "layout");
}

function parseJson(value: FormDataEntryValue | null) {
  if (typeof value !== "string" || !value.trim()) return null;
  try {
    return JSON.parse(value) as unknown;
  } catch {
    return null;
  }
}

export async function saveRoomSetupAction(
  _previousState: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const context = await getActionContext();
  if ("error" in context) return { error: context.error };
  if (!isAdmin(context.member)) {
    return { error: "Only household admins can set up areas." };
  }

  const payload = parseJson(formData.get("payload"));
  const parsed = setupPayloadSchema.safeParse(payload);
  if (!parsed.success) {
    return {
      error: parsed.error.issues[0]?.message ?? "Check the area setup.",
    };
  }

  const setup = parsed.data as RoomSetupPayload;

  const seenNames = new Set<string>();
  for (const room of setup.rooms) {
    const nameKey = room.name.trim().toLowerCase();
    if (seenNames.has(nameKey)) {
      return {
        error: `Two areas are called “${room.name}”. Give each area its own name.`,
      };
    }
    seenNames.add(nameKey);
  }

  const [
    { data: existingRooms },
    { data: existingTasks },
    { data: memberRows },
  ] = await Promise.all([
    context.supabase
      .from("rooms")
      .select("id, name")
      .eq("household_id", context.household.id),
    context.supabase
      .from("tasks")
      .select("id, title, room_id")
      .eq("household_id", context.household.id),
    context.supabase
      .from("household_members")
      .select("id")
      .eq("household_id", context.household.id),
  ]);

  const validMemberIds = new Set(
    ((memberRows ?? []) as { id: string }[]).map((row) => row.id),
  );

  const roomIdByName = new Map(
    ((existingRooms ?? []) as { id: string; name: string }[]).map((room) => [
      room.name.trim().toLowerCase(),
      room.id,
    ]),
  );

  const roomIdByTaskId = new Map(
    ((existingTasks ?? []) as { id: string; room_id: string | null }[]).map(
      (task) => [task.id, task.room_id],
    ),
  );

  const taskKey = (roomId: string, title: string) =>
    `${roomId}::${title.trim().toLowerCase()}`;
  const existingTaskKeys = new Set(
    ((existingTasks ?? []) as { title: string; room_id: string | null }[])
      .filter((task) => Boolean(task.room_id))
      .map((task) => taskKey(task.room_id as string, task.title)),
  );

  const today = dateKeyInTimeZone(new Date(), await getViewerTimeZone());
  const taskNameKey = (roomName: string, title: string) =>
    `${roomName.trim().toLowerCase()}::${title.trim().toLowerCase()}`;

  // On the first setup, spread the chosen jobs across the first month instead
  // of putting every one on today. The first week is capped at three a day;
  // later days carry just enough to finish the selection within the month.
  const dueDateByKey = new Map<string, string>();
  if (!context.household.setup_completed_at) {
    const candidateKeys: string[] = [];
    const candidates: RolloutCandidate[] = [];
    const seen = new Set(existingTaskKeys);

    for (const room of setup.rooms) {
      const existingRoomId = roomIdByName.get(room.name.trim().toLowerCase());
      for (const task of room.tasks) {
        const existingKey = existingRoomId
          ? taskKey(existingRoomId, task.title)
          : null;
        if (existingKey && seen.has(existingKey)) continue;
        const key = taskNameKey(room.name, task.title);
        if (seen.has(key)) continue;
        seen.add(key);
        candidateKeys.push(key);
        candidates.push({
          lastCompletedAt: task.lastCompletedAt ?? null,
          frequencyInterval: task.frequencyInterval,
          frequencyUnit: task.frequencyUnit,
          points: task.points,
        });
      }
    }

    const dates = rolloutDueDates(candidates, parseDateOnly(today));
    candidateKeys.forEach((key, index) => {
      if (dates[index]) dueDateByKey.set(key, dates[index]);
    });
  }

  // Resolve all areas in one parallel wave. New areas are still handled
  // idempotently so a concurrent setup from another admin does not duplicate.
  const resolvedRooms = await Promise.all(
    setup.rooms.map(
      async (
        room,
        index,
      ): Promise<
        { room: RoomSetupRoomInput; roomId: string } | { error: string }
      > => {
        let roomId =
          room.roomId ?? roomIdByName.get(room.name.trim().toLowerCase());

        if (roomId) {
          // Existing area: update name/emoji and preserve its picklist source.
          let updateQuery = context.supabase
            .from("rooms")
            .update({
              name: room.name,
              emoji: room.emoji,
              suggestion_key: room.suggestionKey ?? null,
            })
            .eq("id", roomId)
            .eq("household_id", context.household.id);
          let { error: updateRoomError } = await updateQuery;
          if (updateRoomError && isMissingSuggestionKeyColumn(updateRoomError)) {
            updateQuery = context.supabase
              .from("rooms")
              .update({ name: room.name, emoji: room.emoji })
              .eq("id", roomId)
              .eq("household_id", context.household.id);
            ({ error: updateRoomError } = await updateQuery);
          }
          if (updateRoomError) {
            return { error: friendlySupabaseError(updateRoomError.message) };
          }
        } else {
          const baseRoom = {
            household_id: context.household.id,
            name: room.name,
            emoji: room.emoji,
            sort_order: (existingRooms?.length ?? 0) + index,
          };
          let { data, error } = await context.supabase
            .from("rooms")
            .insert({ ...baseRoom, suggestion_key: room.suggestionKey ?? null })
            .select("id")
            .single();
          if (error && isMissingSuggestionKeyColumn(error)) {
            ({ data, error } = await context.supabase
              .from("rooms")
              .insert(baseRoom)
              .select("id")
              .single());
          }

          if (error) {
            // Another admin may have added the same room a moment ago.
            const { data: raced } = await context.supabase
              .from("rooms")
              .select("id")
              .eq("household_id", context.household.id)
              .ilike("name", room.name)
              .maybeSingle();
            if (!raced) {
              return { error: friendlySupabaseError(error.message) };
            }
            roomId = raced.id as string;
          } else {
            if (!data) {
              return { error: "The area could not be saved just now." };
            }
            roomId = data.id as string;
          }
        }
        roomIdByName.set(room.name.trim().toLowerCase(), roomId);
        return { room, roomId };
      },
    ),
  );

  const roomEntries: { room: RoomSetupRoomInput; roomId: string }[] = [];
  for (const result of resolvedRooms) {
    if ("error" in result) return { error: result.error };
    roomEntries.push(result);
  }

  type TaskPlan = {
    room: RoomSetupRoomInput;
    roomId: string;
    task: RoomSetupTaskInput;
    assigneeIds: string[];
    key: string;
  };

  const taskUpdates: TaskPlan[] = [];
  const taskCreates: (TaskPlan & { dueDate: string })[] = [];

  // Plan every task write up front: validate cross-area moves, skip duplicate
  // titles, and resolve assignees against one household member list.
  for (const { room, roomId } of roomEntries) {
    for (const task of room.tasks) {
      const assigneeIds = Array.from(new Set(task.assigneeIds)).filter((id) =>
        validMemberIds.has(id),
      );
      const key = taskKey(roomId, task.title);

      if (task.taskId) {
        const currentRoomId = roomIdByTaskId.get(task.taskId);
        if (currentRoomId && currentRoomId !== roomId) {
          return {
            error: `“${task.title}” belongs to another area. Copy the area instead of moving its tasks.`,
          };
        }
        taskUpdates.push({ room, roomId, task, assigneeIds, key });
        existingTaskKeys.add(key);
        continue;
      }

      if (existingTaskKeys.has(key)) continue;
      existingTaskKeys.add(key);
      const dueDate =
        dueDateByKey.get(taskNameKey(room.name, task.title)) ?? today;
      taskCreates.push({ room, roomId, task, assigneeIds, key, dueDate });
    }
  }

  type UpdateResult =
    | { error: string }
    | { missing: TaskPlan }
    | { ok: TaskPlan };

  const updateResults = await Promise.all(
    taskUpdates.map(async (entry): Promise<UpdateResult> => {
      // Edit existing task in place (preserves history/id).
      const { data: updated, error: updateError } = await context.supabase
        .from("tasks")
        .update({
          room_id: entry.roomId,
          title: entry.task.title,
          notes: entry.task.notes,
          category: entry.task.category,
          points: entry.task.points,
          duration_minutes: entry.task.durationMinutes,
          frequency_interval: entry.task.frequencyInterval,
          frequency_unit: entry.task.frequencyUnit,
        })
        .eq("id", entry.task.taskId as string)
        .eq("household_id", context.household.id)
        .select("id")
        .maybeSingle();

      if (updateError) {
        return { error: friendlySupabaseError(updateError.message) };
      }
      if (!updated) return { missing: entry };
      return { ok: entry };
    }),
  );

  const updatedTaskIds: string[] = [];
  const updateAssigneeRows: { task_id: string; member_id: string }[] = [];

  for (const result of updateResults) {
    if ("error" in result) return { error: result.error };
    if ("missing" in result) {
      // If the task id wasn't found (deleted), fall through to create.
      const entry = result.missing;
      const dueDate =
        dueDateByKey.get(taskNameKey(entry.room.name, entry.task.title)) ??
        today;
      taskCreates.push({ ...entry, dueDate });
      continue;
    }
    const entry = result.ok;
    const taskId = entry.task.taskId as string;
    updatedTaskIds.push(taskId);
    for (const memberId of entry.assigneeIds) {
      updateAssigneeRows.push({ task_id: taskId, member_id: memberId });
    }
  }

  if (updatedTaskIds.length > 0) {
    await context.supabase
      .from("task_assignees")
      .delete()
      .in("task_id", updatedTaskIds);
    if (updateAssigneeRows.length > 0) {
      await context.supabase.from("task_assignees").insert(updateAssigneeRows);
    }
  }

  if (taskCreates.length > 0) {
    const insertRows = taskCreates.map(({ roomId, task, dueDate }) => ({
      household_id: context.household.id,
      room_id: roomId,
      title: task.title,
      notes: task.notes,
      category: task.category,
      status: "todo",
      priority: "medium",
      points: task.points,
      duration_minutes: task.durationMinutes,
      frequency_interval: task.frequencyInterval,
      frequency_unit: task.frequencyUnit,
      last_completed_at: task.lastCompletedAt ?? null,
      due_date: dueDate,
      created_by: context.user.id,
    }));

    const { data: createdRows, error: createError } = await context.supabase
      .from("tasks")
      .insert(insertRows)
      .select("id, room_id, title");

    if (createError) {
      return { error: friendlySupabaseError(createError.message) };
    }

    const createdIdByKey = new Map<string, string>();
    for (const row of (createdRows ?? []) as {
      id: string;
      room_id: string;
      title: string;
    }[]) {
      createdIdByKey.set(taskKey(row.room_id, row.title), row.id);
    }

    const createAssigneeRows: { task_id: string; member_id: string }[] = [];
    for (const entry of taskCreates) {
      const taskId = createdIdByKey.get(entry.key);
      if (!taskId) continue;
      for (const memberId of entry.assigneeIds) {
        createAssigneeRows.push({ task_id: taskId, member_id: memberId });
      }
    }

    if (createAssigneeRows.length > 0) {
      await context.supabase.from("task_assignees").insert(createAssigneeRows);
    }
  }

  const removedTaskIds = Array.isArray(setup.removedTaskIds)
    ? setup.removedTaskIds
    : [];
  if (removedTaskIds.length > 0) {
    const { error: removeError } = await context.supabase
      .from("tasks")
      .delete()
      .eq("household_id", context.household.id)
      .in("id", removedTaskIds);
    if (removeError) {
      return { error: friendlySupabaseError(removeError.message) };
    }
  }

  const reviewMode = formData.get("reviewMode") === "1";
  const now = new Date().toISOString();
  const { error: householdError } = await context.supabase
    .from("households")
    .update({
      setup_completed_at: context.household.setup_completed_at ?? now,
      ...(reviewMode ? { last_reviewed_at: now } : {}),
    })
    .eq("id", context.household.id);

  if (householdError) {
    return { error: friendlySupabaseError(householdError.message) };
  }

  recordEventAfter(context, "setup_completed", {
    room_count: setup.rooms.length,
    task_count: setup.rooms.reduce(
      (sum, room) => sum + room.tasks.length,
      0,
    ),
  });

  refreshApp();
  redirect("/app");
}

export async function updateRoomAction(
  _previousState: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const context = await getActionContext();
  if ("error" in context) return { error: context.error };
  if (!isAdmin(context.member)) {
    return { error: "Only household admins can edit areas." };
  }

  const roomId = String(formData.get("roomId") ?? "");
  const parsed = z
    .object({
      roomId: z.string().uuid(),
      name: roomNameSchema,
      emoji: emojiSchema,
    })
    .safeParse({
      roomId,
      name: formData.get("name"),
      emoji: formData.get("emoji"),
    });

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Check the area." };
  }

  const { data: conflict } = await context.supabase
    .from("rooms")
    .select("id")
    .eq("household_id", context.household.id)
    .ilike("name", parsed.data.name)
    .neq("id", parsed.data.roomId)
    .maybeSingle();
  if (conflict) {
    return { error: "An area with this name already exists. Pick a different name." };
  }

  const { error } = await context.supabase
    .from("rooms")
    .update({ name: parsed.data.name, emoji: parsed.data.emoji })
    .eq("id", parsed.data.roomId)
    .eq("household_id", context.household.id);

  if (error) return { error: friendlySupabaseError(error.message) };

  refreshApp();
  return { success: "Area updated." };
}

export async function deleteRoomAction(
  _previousState: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const context = await getActionContext();
  if ("error" in context) return { error: context.error };
  if (!isAdmin(context.member)) {
    return { error: "Only household admins can remove areas." };
  }

  const roomId = String(formData.get("roomId") ?? "");
  if (!z.string().uuid().safeParse(roomId).success) {
    return { error: "That area could not be found." };
  }

  const { error } = await context.supabase
    .from("rooms")
    .delete()
    .eq("id", roomId)
    .eq("household_id", context.household.id);

  if (error) return { error: friendlySupabaseError(error.message) };

  refreshApp();
  return { success: "Area removed. Its tasks are still in the house." };
}

export async function addSuggestedTaskAction(
  _previousState: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const context = await getActionContext();
  if ("error" in context) return { error: context.error };
  if (!canCreateTask(context.member, context.household)) {
    return { error: "You do not have permission to add tasks." };
  }

  const parsed = suggestedTaskSchema.safeParse({
    roomId: formData.get("roomId"),
    title: formData.get("title"),
    notes: formData.get("notes"),
    category: formData.get("category"),
    points: Number(formData.get("points")),
    durationMinutes:
      formData.get("durationMinutes") === ""
        ? null
        : Number(formData.get("durationMinutes")),
    frequencyInterval:
      formData.get("frequencyInterval") === ""
        ? null
        : Number(formData.get("frequencyInterval")),
    frequencyUnit: formData.get("frequencyUnit") || null,
  });

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Check the task." };
  }

  const { data: room } = await context.supabase
    .from("rooms")
    .select("id")
    .eq("id", parsed.data.roomId)
    .eq("household_id", context.household.id)
    .maybeSingle();

  if (!room) return { error: "Choose an area from this house." };

  const { data: existingTask } = await context.supabase
    .from("tasks")
    .select("id")
    .eq("household_id", context.household.id)
    .eq("room_id", parsed.data.roomId)
    .ilike("title", parsed.data.title)
    .maybeSingle();
  if (existingTask) {
    return { error: "That task is already in this area." };
  }

  const { error } = await context.supabase.from("tasks").insert({
    household_id: context.household.id,
    room_id: parsed.data.roomId,
    title: parsed.data.title,
    notes: parsed.data.notes,
    category: parsed.data.category,
    status: "todo",
    priority: "medium",
    points: parsed.data.points,
    duration_minutes: parsed.data.durationMinutes,
    frequency_interval: parsed.data.frequencyInterval,
    frequency_unit: parsed.data.frequencyUnit,
    due_date: dateKeyInTimeZone(new Date(), await getViewerTimeZone()),
    created_by: context.user.id,
  });

  if (error) return { error: friendlySupabaseError(error.message) };

  refreshApp();
  return { success: `${parsed.data.title} added.` };
}

export async function completeRoutineReviewAction(): Promise<ActionState> {
  const context = await getActionContext();
  if ("error" in context) return { error: context.error };
  if (!isAdmin(context.member)) {
    return { error: "Only household admins can complete a routine review." };
  }

  const now = new Date().toISOString();
  const { error } = await context.supabase
    .from("households")
    .update({
      setup_completed_at: context.household.setup_completed_at ?? now,
      last_reviewed_at: now,
    })
    .eq("id", context.household.id);

  if (error) return { error: friendlySupabaseError(error.message) };

  refreshApp();
  return { success: "Review saved. We'll prompt the next one when it's due." };
}
