import type { FrequencyUnit, TaskCategory } from "@/lib/types";

export type WizardRoom = {
  key: string;
  name: string;
  emoji: string;
  suggestionKey?: string;
  /** Existing saved room being edited in setup. */
  existingRoomId?: string;
  custom?: boolean;
};

export type DraftTask = {
  id: string;
  /** Existing saved task id when editing. Never set on copies. */
  taskId?: string;
  roomKey: string;
  title: string;
  notes: string | null;
  category: TaskCategory;
  points: number;
  durationMinutes: number | null;
  interval: number | null;
  unit: FrequencyUnit | null;
  selected: boolean;
  /** 0 = dirty, 100 = just cleaned. Drives the back-dated last completion. */
  state: number;
  /** Ready-made suggestion stage: 1 start, 2 add next, 3 less often. */
  stage?: 1 | 2 | 3;
  custom?: boolean;
};

/**
 * Every adult (and kid) needs at least one job only while the household is
 * first being set up. Ongoing area and job management can leave people with
 * no jobs or leave jobs unassigned.
 */
export function requiresEveryMemberJob(household: {
  setup_completed_at: string | null;
}) {
  return !household.setup_completed_at;
}

/**
 * Copies draft jobs into a new area. Copies are independent: they never keep
 * the source task id, so saving them creates new jobs rather than moving the
 * originals. Assignments are carried over onto the copied draft ids.
 */
export function copyDrafts(
  drafts: DraftTask[],
  assignments: Record<string, string[]>,
  roomKey: string,
) {
  const idMap = new Map<string, string>();
  const tasks = drafts.map((draft, index) => {
    const id = `${roomKey}::${index}::${draft.title}`;
    idMap.set(draft.id, id);
    const copy: DraftTask = { ...draft, id, roomKey };
    delete copy.taskId;
    return copy;
  });

  const copiedAssignments: Record<string, string[]> = {};
  for (const [draftId, memberIds] of Object.entries(assignments)) {
    const nextId = idMap.get(draftId);
    if (nextId && memberIds.length > 0) {
      copiedAssignments[nextId] = [...memberIds];
    }
  }

  return { tasks, assignments: copiedAssignments };
}

/**
 * Area keys whose names clash with another area in the setup, or with a saved
 * area that is not the one being edited. Saving a clash would merge two areas.
 */
export function roomNameConflicts(
  rooms: { key: string; name: string; existingRoomId?: string }[],
  savedRooms: { id: string; name: string }[],
) {
  const conflicts = new Set<string>();
  const firstKeyByName = new Map<string, string>();

  for (const room of rooms) {
    const name = room.name.trim().toLowerCase();
    if (!name) continue;

    const firstKey = firstKeyByName.get(name);
    if (firstKey === undefined) {
      firstKeyByName.set(name, room.key);
    } else {
      conflicts.add(firstKey);
      conflicts.add(room.key);
    }

    const clashesWithSaved = savedRooms.some(
      (saved) =>
        saved.id !== room.existingRoomId &&
        saved.name.trim().toLowerCase() === name,
    );
    if (clashesWithSaved) conflicts.add(room.key);
  }

  return conflicts;
}

/** Name for a copy of an area: "Bathroom (copy)", then "Bathroom (copy 2)". */
export function copyName(sourceName: string, takenNames: Set<string>) {
  const base = sourceName.trim() || "Area";
  let name = `${base} (copy)`;
  let index = 2;
  while (takenNames.has(name.toLowerCase())) {
    name = `${base} (copy ${index})`;
    index += 1;
  }
  return name;
}
