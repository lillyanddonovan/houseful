"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { friendlySupabaseError, getActionContext } from "@/lib/action-context";
import { recordEvent } from "@/lib/analytics";
import { canCreateTask, isAdmin } from "@/lib/permissions";
import { createClient } from "@/lib/supabase/server";
import { toDateKey } from "@/lib/utils";
import { rolloutDueDates } from "@/lib/rollout";
import type { RolloutCandidate } from "@/lib/rollout";
import type { ActionState, RoomSetupPayload } from "@/lib/types";

type ActionClient = Awaited<ReturnType<typeof createClient>>;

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
  tasks: z.array(setupTaskSchema).max(80),
});

const setupPayloadSchema = z.object({
  rooms: z.array(setupRoomSchema).min(1, "Choose at least one room.").max(30),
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

async function filterMemberIds(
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

  const { data: existingRooms } = await context.supabase
    .from("rooms")
    .select("id, name")
    .eq("household_id", context.household.id);

  const roomIdByName = new Map(
    ((existingRooms ?? []) as { id: string; name: string }[]).map((room) => [
      room.name.trim().toLowerCase(),
      room.id,
    ]),
  );

  const { data: existingTasks } = await context.supabase
    .from("tasks")
    .select("id, title, room_id")
    .eq("household_id", context.household.id);

  const taskKey = (roomId: string, title: string) =>
    `${roomId}::${title.trim().toLowerCase()}`;
  const existingTaskKeys = new Set(
    ((existingTasks ?? []) as { title: string; room_id: string | null }[])
      .filter((task) => Boolean(task.room_id))
      .map((task) => taskKey(task.room_id as string, task.title)),
  );

  const today = toDateKey(new Date());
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

    const dates = rolloutDueDates(candidates);
    candidateKeys.forEach((key, index) => {
      if (dates[index]) dueDateByKey.set(key, dates[index]);
    });
  }

  for (const [index, room] of setup.rooms.entries()) {
    let roomId = room.roomId ?? roomIdByName.get(room.name.trim().toLowerCase());

    if (roomId) {
      // Existing area: update name/emoji (idempotent, preserves room id/data).
      const { error: updateRoomError } = await context.supabase
        .from("rooms")
        .update({ name: room.name, emoji: room.emoji })
        .eq("id", roomId)
        .eq("household_id", context.household.id);
      if (updateRoomError) {
        return { error: friendlySupabaseError(updateRoomError.message) };
      }
      roomIdByName.set(room.name.trim().toLowerCase(), roomId);
    } else {
      const { data, error } = await context.supabase
        .from("rooms")
        .insert({
          household_id: context.household.id,
          name: room.name,
          emoji: room.emoji,
          sort_order: (existingRooms?.length ?? 0) + index,
        })
        .select("id")
        .single();

      if (error) {
        // Another admin may have added the same room a moment ago.
        const { data: raced } = await context.supabase
          .from("rooms")
          .select("id")
          .eq("household_id", context.household.id)
          .ilike("name", room.name)
          .maybeSingle();
        if (!raced) return { error: friendlySupabaseError(error.message) };
        roomId = raced.id as string;
      } else {
        roomId = data.id as string;
      }
      roomIdByName.set(room.name.trim().toLowerCase(), roomId);
    }

    for (const task of room.tasks) {
      const assigneeIds = await filterMemberIds(
        context.supabase,
        context.household.id,
        task.assigneeIds,
      );

      if (task.taskId) {
        // Edit existing task in place (preserves history/id).
        const { data: updated, error: updateError } = await context.supabase
          .from("tasks")
          .update({
            room_id: roomId,
            title: task.title,
            notes: task.notes,
            category: task.category,
            points: task.points,
            duration_minutes: task.durationMinutes,
            frequency_interval: task.frequencyInterval,
            frequency_unit: task.frequencyUnit,
          })
          .eq("id", task.taskId)
          .eq("household_id", context.household.id)
          .select("id")
          .maybeSingle();

        if (updateError) return { error: friendlySupabaseError(updateError.message) };
        if (updated) {
          await context.supabase
            .from("task_assignees")
            .delete()
            .eq("task_id", task.taskId);
          if (assigneeIds.length > 0) {
            await context.supabase.from("task_assignees").insert(
              assigneeIds.map((memberId) => ({
                task_id: task.taskId as string,
                member_id: memberId,
              })),
            );
          }
          existingTaskKeys.add(taskKey(roomId, task.title));
          continue;
        }
        // If the task id wasn't found (deleted), fall through to create.
      }

      const key = taskKey(roomId, task.title);
      if (existingTaskKeys.has(key)) continue;

      const dueDate =
        dueDateByKey.get(taskNameKey(room.name, task.title)) ?? today;
      const { data: created, error } = await context.supabase
        .from("tasks")
        .insert({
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
        })
        .select("id")
        .single();

      if (error) return { error: friendlySupabaseError(error.message) };

      existingTaskKeys.add(key);

      if (assigneeIds.length > 0) {
        await context.supabase.from("task_assignees").insert(
          assigneeIds.map((memberId) => ({
            task_id: created.id as string,
            member_id: memberId,
          })),
        );
      }
    }
  }

  const { error: householdError } = await context.supabase
    .from("households")
    .update({
      setup_completed_at:
        context.household.setup_completed_at ?? new Date().toISOString(),
    })
    .eq("id", context.household.id);

  if (householdError) {
    return { error: friendlySupabaseError(householdError.message) };
  }

  await recordEvent(context, "setup_completed", {
    room_count: setup.rooms.length,
    task_count: setup.rooms.reduce(
      (sum, room) => sum + room.tasks.length,
      0,
    ),
  });

  refreshApp();
  redirect("/app");
}

export async function createRoomAction(
  _previousState: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const context = await getActionContext();
  if ("error" in context) return { error: context.error };
  if (!isAdmin(context.member)) {
    return { error: "Only household admins can add areas." };
  }

  const parsed = z
    .object({ name: roomNameSchema, emoji: emojiSchema })
    .safeParse({
      name: formData.get("name"),
      emoji: formData.get("emoji"),
    });

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Check the area." };
  }

  const { data: existing } = await context.supabase
    .from("rooms")
    .select("id")
    .eq("household_id", context.household.id)
    .ilike("name", parsed.data.name)
    .maybeSingle();
  if (existing) {
    return { error: "An area with this name already exists. Pick a different name." };
  }

  const { data: last } = await context.supabase
    .from("rooms")
    .select("sort_order")
    .eq("household_id", context.household.id)
    .order("sort_order", { ascending: false })
    .limit(1)
    .maybeSingle();

  const { error } = await context.supabase.from("rooms").insert({
    household_id: context.household.id,
    name: parsed.data.name,
    emoji: parsed.data.emoji,
    sort_order: ((last?.sort_order as number | undefined) ?? 0) + 1,
  });

  if (error) return { error: friendlySupabaseError(error.message) };

  refreshApp();
  return { success: `${parsed.data.name} is ready for its jobs.` };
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
  return { success: "Area removed. Its jobs are still in the house." };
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
    return { error: "That job is already in this area." };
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
    due_date: toDateKey(new Date()),
    created_by: context.user.id,
  });

  if (error) return { error: friendlySupabaseError(error.message) };

  refreshApp();
  return { success: `${parsed.data.title} added.` };
}

export async function duplicateRoomAction(
  _previousState: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const context = await getActionContext();
  if ("error" in context) return { error: context.error };
  if (!isAdmin(context.member)) {
    return { error: "Only household admins can duplicate areas." };
  }

  const parsed = z
    .object({
      roomId: z.string().uuid(),
      name: roomNameSchema,
    })
    .safeParse({
      roomId: formData.get("roomId"),
      name: formData.get("name"),
    });

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Check the area." };
  }

  const { data: source } = await context.supabase
    .from("rooms")
    .select("id, name, emoji, sort_order")
    .eq("id", parsed.data.roomId)
    .eq("household_id", context.household.id)
    .maybeSingle();
  if (!source) return { error: "We couldn’t find that area." };

  const { data: nameConflict } = await context.supabase
    .from("rooms")
    .select("id")
    .eq("household_id", context.household.id)
    .ilike("name", parsed.data.name)
    .maybeSingle();
  if (nameConflict) {
    return { error: "An area with this name already exists. Pick a different name." };
  }

  const { data: last } = await context.supabase
    .from("rooms")
    .select("sort_order")
    .eq("household_id", context.household.id)
    .order("sort_order", { ascending: false })
    .limit(1)
    .maybeSingle();

  const { data: newRoom, error: roomError } = await context.supabase
    .from("rooms")
    .insert({
      household_id: context.household.id,
      name: parsed.data.name,
      emoji: source.emoji,
      sort_order: ((last?.sort_order as number | undefined) ?? 0) + 1,
    })
    .select("id")
    .single();

  if (roomError || !newRoom) {
    return { error: friendlySupabaseError(roomError?.message ?? "Could not duplicate area.") };
  }

  const { data: sourceTasks } = await context.supabase
    .from("tasks")
    .select("title, notes, category, status, priority, points, duration_minutes, frequency_interval, frequency_unit, created_by")
    .eq("household_id", context.household.id)
    .eq("room_id", source.id)
    .neq("status", "done");

  const toCopy = (sourceTasks ?? []).filter((t) => String(t.title ?? "").trim().length > 0);
  if (toCopy.length > 0) {
    const { error: taskError } = await context.supabase.from("tasks").insert(
      toCopy.map((task) => ({
        household_id: context.household.id,
        room_id: newRoom.id,
        title: task.title,
        notes: task.notes ?? null,
        category: task.category,
        status: "todo",
        priority: task.priority ?? "medium",
        points: task.points ?? 10,
        duration_minutes: task.duration_minutes ?? null,
        frequency_interval: task.frequency_interval ?? null,
        frequency_unit: task.frequency_unit ?? null,
        due_date: toDateKey(new Date()),
        created_by: task.created_by ?? context.user.id,
      })),
    );
    if (taskError) {
      return { error: friendlySupabaseError(taskError.message) };
    }
  }

  refreshApp();
  return { success: `${parsed.data.name} was added.` };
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
