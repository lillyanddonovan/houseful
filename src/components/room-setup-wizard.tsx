"use client";

import { useActionState, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  ChevronDown,
  Clock,
  Layers,
  Loader2,
  Plus,
  RotateCcw,
  Shuffle,
  SkipForward,
  Sparkles,
  Star,
  Users,
  X,
} from "lucide-react";
import { saveRoomSetupAction } from "@/app/actions/rooms";
import { AppEmoji } from "@/components/app-emoji";
import { Avatar, Badge, Button, inputClass, selectClass } from "@/components/ui";
import { CATEGORY_META, CATEGORY_ORDER } from "@/lib/constants";
import {
  ROOM_EMOJIS,
  ROOM_SUGGESTIONS,
  STAGE_META,
  suggestionForKey,
  suggestionForRoomName,
} from "@/lib/room-catalog";
import type {
  ActionState,
  FrequencyUnit,
  Household,
  HouseholdMember,
  Room,
  RoomSetupPayload,
  Task,
  TaskCategory,
} from "@/lib/types";
import {
  clamp,
  cn,
  daysBetween,
  effortFromPointsDuration,
  frequencyDays,
  frequencyLabel,
  pointsForEffortMinutes,
  toDateKey,
  todayKey,
} from "@/lib/utils";
import type { EffortLevel } from "@/lib/utils";
import {
  copyDrafts,
  copyName,
  requiresEveryMemberJob,
  roomNameConflicts,
  type DraftTask,
  type WizardRoom,
} from "@/lib/room-setup";

const PREFERRED_ROOMS = [
  "kitchen",
  "bathroom",
  "living-room",
  "bedroom",
  "laundry",
  "meals-and-food",
];
const FEATURED_AREA_KEYS = PREFERRED_ROOMS;
const STEPS = ["Areas & tasks", "Deal the cards"];

function shuffleIds(ids: string[]) {
  const copy = [...ids];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function uniqueRoomName(name: string, takenNames: Set<string>) {
  const base = name.trim() || "Area";
  if (!takenNames.has(base.toLowerCase())) return base;
  let i = 2;
  while (takenNames.has(`${base} ${i}`.toLowerCase())) i += 1;
  return `${base} ${i}`;
}

function savedRoomSuggestionKey(room: Room): string | null {
  return room.suggestion_key ?? suggestionForRoomName(room.name)?.key ?? null;
}

function suggestionRoom(suggestionKey: string, takenNames: Set<string>): WizardRoom | null {
  const suggestion = ROOM_SUGGESTIONS.find((room) => room.key === suggestionKey);
  if (!suggestion) return null;
  const name = uniqueRoomName(suggestion.name, takenNames);
  const key =
    name === suggestion.name
      ? suggestion.key
      : `${suggestion.key}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  return {
    key,
    name,
    emoji: suggestion.emoji,
    suggestionKey: suggestion.key,
  };
}

function initialSetupRoom(rooms: Room[]): WizardRoom | null {
  const existing = new Set(
    rooms.map((room) => room.name.trim().toLowerCase()),
  );
  for (const key of PREFERRED_ROOMS) {
    const suggestion = ROOM_SUGGESTIONS.find((room) => room.key === key);
    if (!suggestion || existing.has(suggestion.name.trim().toLowerCase())) {
      continue;
    }
    return suggestionRoom(suggestion.key, existing);
  }
  // Fall back to any suggestion not already present.
  for (const suggestion of ROOM_SUGGESTIONS) {
    if (!existing.has(suggestion.name.trim().toLowerCase())) {
      return suggestionRoom(suggestion.key, existing);
    }
  }
  return null;
}

function tasksForRoom(room: WizardRoom): DraftTask[] {
  if (!room.suggestionKey) return [];
  const suggestion = ROOM_SUGGESTIONS.find((item) => item.key === room.suggestionKey);
  if (!suggestion) return [];
  return suggestion.tasks.map((task) => ({
    id: `${room.key}::${task.title}`,
    roomKey: room.key,
    title: task.title,
    notes: task.notes ?? null,
    category: task.category,
    points: task.points,
    durationMinutes: task.durationMinutes,
    interval: task.interval,
    unit: task.unit,
    selected: task.stage === 1,
    state: 50,
    stage: task.stage,
  }));
}

/**
 * Turns a saved job into an editable draft, keeping where it sits on its
 * rhythm so a duplicated room starts at the same point in the cycle.
 */
function copiedTaskFromTask(task: Task, roomKey: string, index: number): DraftTask {
  const cycle = frequencyDays(task.frequency_interval, task.frequency_unit);
  let state = 60;
  if (cycle && task.last_completed_at) {
    const days = Math.max(
      0,
      daysBetween(toDateKey(new Date(task.last_completed_at)), todayKey()),
    );
    state = clamp(
      Math.round((100 - (days / (2 * cycle)) * 100) / 5) * 5,
      0,
      100,
    );
  }
  return {
    id: `${roomKey}::${index}::${task.title}`,
    roomKey,
    title: task.title,
    notes: task.notes ?? null,
    category: task.category,
    points: task.points,
    durationMinutes: task.duration_minutes,
    interval: task.frequency_interval,
    unit: task.frequency_unit,
    selected: true,
    state,
  };
}

/** Draft jobs and current assignments for a copy of a saved area. */
function draftsFromSavedArea(savedTasks: Task[], roomKey: string) {
  const open = savedTasks.filter((task) => task.status !== "done");
  const drafts = open.map((task, index) => copiedTaskFromTask(task, roomKey, index));
  const assignments: Record<string, string[]> = {};
  open.forEach((task, index) => {
    const memberIds = (task.assignees ?? []).map((member) => member.id);
    if (memberIds.length > 0) assignments[drafts[index].id] = memberIds;
  });
  return { drafts, assignments };
}

function startingReviewState({
  rooms,
  tasks,
  storageKey,
  startAtDeal = false,
  useSaved = true,
}: {
  rooms: Room[];
  tasks: Task[];
  storageKey: string;
  startAtDeal?: boolean;
  useSaved?: boolean;
}) {
  const saved = useSaved ? readSavedWizardDraft(storageKey) : null;
  if (saved?.selectedRooms?.length) {
    const selectedRooms = saved.selectedRooms ?? [];
    return {
      selectedRooms,
      draftTasks: Array.isArray(saved.draftTasks) ? saved.draftTasks : [],
      assignments:
        saved.assignments && typeof saved.assignments === "object"
          ? saved.assignments
          : {},
      activeRoomKey: saved.activeRoomKey ?? selectedRooms[0]?.key ?? null,
      addingArea: false,
      step: saved.step === 1 ? 1 : 0,
      includeKids: Boolean(saved.includeKids),
    };
  }

  const selectedRooms: WizardRoom[] = rooms.map((room) => ({
    key: `existing-${room.id}`,
    name: room.name,
    emoji: room.emoji,
    existingRoomId: room.id,
    suggestionKey: savedRoomSuggestionKey(room) ?? undefined,
  }));
  const draftTasks: DraftTask[] = [];
  const assignments: Record<string, string[]> = {};

  for (const room of rooms) {
    const key = `existing-${room.id}`;
    const roomTasks = tasks.filter((task) => task.room_id === room.id);
    const existingDrafts = roomTasks.map((task, index) => ({
      ...copiedTaskFromTask(task, key, index),
      id: `existing-task-${task.id}`,
      taskId: task.id,
    }));
    draftTasks.push(...existingDrafts);
    existingDrafts.forEach((draft, index) => {
      const memberIds = (roomTasks[index].assignees ?? []).map(
        (member) => member.id,
      );
      if (memberIds.length > 0) assignments[draft.id] = memberIds;
    });

    const existingTitles = new Set(
      existingDrafts.map((draft) => draft.title.trim().toLowerCase()),
    );
    const suggestion =
      suggestionForKey(room.suggestion_key) ?? suggestionForRoomName(room.name);
    const suggestionDrafts: DraftTask[] = (suggestion?.tasks ?? [])
      .filter(
        (task) => !existingTitles.has(task.title.trim().toLowerCase()),
      )
      .map((task, index) => ({
        id: `${key}::suggestion::${index}::${task.title}`,
        roomKey: key,
        title: task.title,
        notes: task.notes ?? null,
        category: task.category,
        points: task.points,
        durationMinutes: task.durationMinutes,
        interval: task.interval,
        unit: task.unit,
        selected: false,
        state: 50,
        stage: task.stage,
      }));
    draftTasks.push(...suggestionDrafts);
  }

  return {
    selectedRooms,
    draftTasks,
    assignments,
    activeRoomKey: selectedRooms[0]?.key ?? null,
    addingArea: selectedRooms.length === 0,
    step: startAtDeal ? 1 : 0,
    includeKids: false,
  };
}

type SavedWizardDraft = {
  selectedRooms?: WizardRoom[];
  draftTasks?: DraftTask[];
  assignments?: Record<string, string[]>;
  activeRoomKey?: string | null;
  step?: number;
  includeKids?: boolean;
};

function readSavedWizardDraft(storageKey: string): SavedWizardDraft | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(storageKey);
    if (!raw) return null;
    return JSON.parse(raw) as SavedWizardDraft;
  } catch {
    return null;
  }
}

/**
 * Where the wizard starts: a saved in-progress draft, a first suggested area
 * during initial setup, and/or a copy of a saved area when arriving from the
 * Areas page. Computed once so each piece of state starts from the same view.
 */
function startingWizardState({
  household,
  rooms,
  tasks,
  storageKey,
  duplicateRoomId,
  useSaved = true,
}: {
  household: Household;
  rooms: Room[];
  tasks: Task[];
  storageKey: string;
  duplicateRoomId?: string;
  useSaved?: boolean;
}) {
  const saved = useSaved ? readSavedWizardDraft(storageKey) : null;
  const hasSavedRooms = Boolean(saved?.selectedRooms?.length);

  let selectedRooms: WizardRoom[] = [];
  let draftTasks: DraftTask[] = [];
  let assignments: Record<string, string[]> = {};
  let activeRoomKey: string | null = null;
  let step = 0;
  let includeKids = false;

  if (hasSavedRooms && saved) {
    selectedRooms = saved.selectedRooms ?? [];
    draftTasks = Array.isArray(saved.draftTasks) ? saved.draftTasks : [];
    assignments =
      saved.assignments && typeof saved.assignments === "object" ? saved.assignments : {};
    activeRoomKey = saved.activeRoomKey ?? selectedRooms[0]?.key ?? null;
    step = saved.step === 1 ? 1 : 0;
    includeKids = Boolean(saved.includeKids);
  } else if (requiresEveryMemberJob(household)) {
    const room = initialSetupRoom(rooms);
    if (room) {
      selectedRooms = [room];
      draftTasks = tasksForRoom(room);
      activeRoomKey = room.key;
    }
  }

  const source = duplicateRoomId
    ? rooms.find((room) => room.id === duplicateRoomId)
    : undefined;
  // A stable key stops a reload from adding the same copy twice.
  const key = source ? `from-area-${source.id}` : "";
  const alreadyCopied = selectedRooms.some((room) => room.key === key);
  if (source && !alreadyCopied) {
    const taken = new Set(
      [...rooms, ...selectedRooms].map((room) => room.name.trim().toLowerCase()),
    );
    const copy = draftsFromSavedArea(
      tasks.filter((task) => task.room_id === source.id),
      key,
    );
    selectedRooms = [
      ...selectedRooms,
      {
        key,
        name: copyName(source.name, taken),
        emoji: source.emoji,
        suggestionKey: savedRoomSuggestionKey(source) ?? undefined,
        custom: true,
      },
    ];
    draftTasks = [...draftTasks, ...copy.drafts];
    assignments = { ...assignments, ...copy.assignments };
    activeRoomKey = key;
    step = 0;
  }

  return {
    selectedRooms,
    draftTasks,
    assignments,
    activeRoomKey,
    addingArea: selectedRooms.length === 0,
    step,
    includeKids,
  };
}

function StepDots({ step }: { step: number }) {  return (
    <div className="flex items-center gap-1.5">
      {STEPS.map((label, index) => (
        <div key={label} className="flex items-center gap-1.5">
          <span
            className={cn(
              "flex h-6 w-6 items-center justify-center rounded-full text-[10px] font-semibold",
              index < step
                ? "bg-teal text-white"
                : index === step
                  ? "bg-deep text-white"
                  : "bg-mist text-muted",
            )}
          >
            {index < step ? <Check className="h-3 w-3" strokeWidth={3} /> : index + 1}
          </span>
          <span
            className={cn(
              "hidden text-[10px] font-semibold uppercase tracking-[0.12em] sm:block",
              index === step ? "text-deep" : "text-muted",
            )}
          >
            {label}
          </span>
          {index < STEPS.length - 1 && (
            <span className="mx-1 h-px w-4 bg-line sm:w-7" />
          )}
        </div>
      ))}
    </div>
  );
}

function FrequencyEditor({
  interval,
  unit,
  onChange,
}: {
  interval: number | null;
  unit: FrequencyUnit | null;
  onChange: (interval: number | null, unit: FrequencyUnit | null) => void;
}) {
  const repeating = Boolean(interval && unit);
  return (
    <div className="flex items-center gap-1.5">
      <Clock className="h-3.5 w-3.5 shrink-0 text-muted" />
      <button
        type="button"
        onClick={() => {
          if (repeating) onChange(null, null);
          else onChange(1, "week");
        }}
        className={cn(
          "rounded-lg px-2 py-1 text-[10px] font-semibold transition-colors",
          repeating ? "bg-mist text-muted hover:text-deep" : "bg-deep text-white",
        )}
      >
        One-off
      </button>
      {repeating ? (
        <span className="flex items-center gap-1 text-[10px] text-muted">
          <span>every</span>
          <input
            type="number"
            min={1}
            max={365}
            value={interval ?? 1}
            onChange={(event) => {
              const value = Number(event.target.value);
              onChange(
                Number.isFinite(value) && value > 0 ? value : 1,
                unit ?? "week",
              );
            }}
            className="h-7 w-12 rounded-lg border border-line bg-paper px-1.5 text-center text-[11px] text-deep focus:border-teal focus:outline-none"
            aria-label="Repeat interval"
          />
          <select
            value={unit ?? "week"}
            onChange={(event) =>
              onChange(interval ?? 1, event.target.value as FrequencyUnit)
            }
            className="h-7 rounded-lg border border-line bg-paper px-1 text-[10px] text-deep focus:border-teal focus:outline-none"
            aria-label="Repeat unit"
          >
            <option value="day">day(s)</option>
            <option value="week">week(s)</option>
            <option value="month">month(s)</option>
            <option value="year">year(s)</option>
          </select>
        </span>
      ) : (
        <span className="text-[10px] text-muted">does not repeat</span>
      )}
    </div>
  );
}

const EFFORT_LEVELS: EffortLevel[] = [1, 2, 3];
const EFFORT_LABEL: Record<EffortLevel, string> = {
  1: "Light",
  2: "Medium",
  3: "Heavy",
};

/**
 * The "current state" slider runs from needs doing to just done. It writes a
 * back-dated last completion, so a job that starts behind simply arrives
 * already due — urgency still comes only from the rhythm and the last time
 * the job was done.
 */
function stateToLastCompleted(
  state: number,
  interval: number | null,
  unit: FrequencyUnit | null,
) {
  const cycle = frequencyDays(interval, unit);
  if (!cycle) return null;
  const elapsedDays = ((100 - state) / 100) * 2 * cycle;
  return new Date(Date.now() - elapsedDays * 86_400_000).toISOString();
}

function describeState(
  state: number,
  interval: number | null,
  unit: FrequencyUnit | null,
) {
  const cycle = frequencyDays(interval, unit);
  if (!cycle) return "One-off";
  const days = Math.round(((100 - state) / 100) * 2 * cycle);
  if (days <= 0) return "Just done";
  if (days === 1) return "Last done yesterday";
  return `Last done about ${days} days ago`;
}

function SetupTaskRow({
  task,
  onUpdate,
  onRemove,
}: {
  task: DraftTask;
  onUpdate: (patch: Partial<DraftTask>) => void;
  onRemove: () => void;
}) {
  const repeating = Boolean(task.interval && task.unit);
  const level = effortFromPointsDuration(task.points, task.durationMinutes);
  const duration = task.durationMinutes ?? 10;

  return (
    <div
      className={cn(
        "rounded-2xl border transition-all",
        task.selected
          ? "border-seaglass/80 bg-paper shadow-[0_10px_26px_-24px_rgba(48,75,80,0.9)]"
          : "border-transparent bg-transparent hover:bg-wash/70",
      )}
    >
      <div className="flex items-center gap-3 px-2 py-2.5 sm:px-3">
        <button
          type="button"
          onClick={() => onUpdate({ selected: !task.selected })}
          className={cn(
            "tap-target flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border-2 transition-colors",
            task.selected
              ? "border-deep bg-deep text-white"
              : "border-seaglass bg-paper text-transparent hover:border-teal",
          )}
          aria-label={task.selected ? `Remove ${task.title}` : `Add ${task.title}`}
          aria-pressed={task.selected}
        >
          <Check className="h-3.5 w-3.5" strokeWidth={3} />
        </button>

        <input
          value={task.title}
          onChange={(event) => onUpdate({ title: event.target.value })}
          placeholder="Task name"
          className={cn(
            "min-w-0 flex-1 rounded-md border border-transparent bg-transparent px-1.5 py-0.5 text-[13.5px] font-medium text-deep transition-colors hover:border-line hover:bg-wash/50 focus:border-seaglass focus:bg-wash focus:outline-none",
            !task.selected && "text-muted",
          )}
          aria-label="Task name"
        />

        {task.custom ? (
          <button
            type="button"
            onClick={onRemove}
            className="tap-target inline-flex min-h-9 shrink-0 items-center rounded-md px-2 text-[11px] font-semibold text-clay hover:bg-[#f5eae6]"
          >
            Remove
          </button>
        ) : (
          <span className="shrink-0 text-[10.5px] font-medium uppercase tracking-[0.1em] text-muted">
            {frequencyLabel(task.interval, task.unit)}
          </span>
        )}
      </div>

      {task.selected && (
        <div className="space-y-3.5 px-3 pb-3.5 pt-1 sm:px-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-[10.5px] font-semibold uppercase tracking-[0.14em] text-muted">
                Effort
              </p>
              <div className="mt-1.5 flex items-center gap-1.5">
                {EFFORT_LEVELS.map((value) => (
                  <button
                    key={value}
                    type="button"
                    onClick={() =>
                      onUpdate({
                        points: pointsForEffortMinutes(value, duration),
                      })
                    }
                    className={cn(
                      "h-2.5 w-2.5 rounded-full border transition-colors",
                      level >= value
                        ? "border-deep bg-deep"
                        : "border-seaglass bg-transparent hover:border-teal",
                    )}
                    aria-label={`${EFFORT_LABEL[value]} effort`}
                    aria-pressed={level === value}
                  />
                ))}
                <span className="ml-1 text-[10px] font-semibold text-deep">
                  {EFFORT_LABEL[level]} · {task.points} pts
                </span>
              </div>
              <p className="mt-1 text-[10.5px] text-muted">Points are based on effort and time.</p>
            </div>

            <label className="text-right">
              <span className="block text-[10.5px] font-semibold uppercase tracking-[0.14em] text-muted">
                Takes
              </span>
              <span className="mt-1 inline-flex items-center gap-1 text-[11px] text-muted">
                <input
                  type="number"
                  min={1}
                  max={1440}
                  value={duration}
                  onChange={(event) => {
                    const nextDuration = Math.max(1, Number(event.target.value) || 1);
                    onUpdate({
                      durationMinutes: nextDuration,
                      points: pointsForEffortMinutes(level, nextDuration),
                    });
                  }}
                  className="h-7 w-11 rounded-lg border border-line bg-paper text-center text-[11px] font-semibold text-deep focus:border-teal focus:outline-none"
                  aria-label={`Minutes for ${task.title}`}
                />
                min
              </span>
            </label>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] text-muted">Every</span>
            <input
              type="number"
              min={1}
              max={365}
              value={task.interval ?? 1}
              disabled={!repeating}
              onChange={(event) => {
                const value = Number(event.target.value);
                onUpdate({
                  interval: Number.isFinite(value) && value > 0 ? value : 1,
                  unit: task.unit ?? "week",
                });
              }}
              className="h-8 w-12 rounded-lg border border-line bg-paper text-center text-[12px] font-semibold text-deep focus:border-teal focus:outline-none disabled:opacity-40"
              aria-label="Repeat interval"
            />
            <select
              value={repeating ? (task.unit ?? "week") : "none"}
              onChange={(event) => {
                if (event.target.value === "none") {
                  onUpdate({ interval: null, unit: null });
                  return;
                }
                onUpdate({
                  interval: task.interval ?? 1,
                  unit: event.target.value as FrequencyUnit,
                });
              }}
              className="h-8 rounded-lg border border-line bg-paper px-2 text-[11.5px] text-deep focus:border-teal focus:outline-none"
              aria-label="Repeat unit"
            >
              <option value="none">does not repeat</option>
              <option value="day">days</option>
              <option value="week">weeks</option>
              <option value="month">months</option>
              <option value="year">years</option>
            </select>
          </div>

          <div>
            <div className="flex items-center justify-between gap-2">
              <p className="text-[10.5px] font-semibold uppercase tracking-[0.14em] text-muted">
                Current state
              </p>
              <p className="text-[10.5px] text-muted">
                {describeState(task.state, task.interval, task.unit)}
              </p>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              step={5}
              value={task.state}
              onChange={(event) =>
                onUpdate({ state: Number(event.target.value) })
              }
              className="mt-2 h-1.5 w-full cursor-pointer appearance-none rounded-full bg-mist accent-teal"
              aria-label={`How recently ${task.title} was done`}
            />
            <div className="mt-1 flex justify-between text-[10.5px] text-muted">
              <span>Not done in a while</span>
              <span>Just done</span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export function RoomSetupWizard({
  household,
  members,
  rooms,
  tasks,
  duplicateRoomId,
  reviewMode = false,
  dealMode = false,
}: {
  household: Household;
  members: HouseholdMember[];
  rooms: Room[];
  tasks: Task[];
  duplicateRoomId?: string;
  reviewMode?: boolean;
  dealMode?: boolean;
}) {
  const existingNames = useMemo(
    () => new Set(rooms.map((room) => room.name.trim().toLowerCase())),
    [rooms],
  );
  const storageKey = dealMode
    ? `houseful-deal-${household.id}`
    : reviewMode
      ? `houseful-rhythm-${household.id}-${household.last_reviewed_at ?? household.setup_completed_at ?? "new"}`
      : `houseful-setup-${household.id}`;
  const [initial] = useState(() =>
    reviewMode || dealMode
      ? startingReviewState({
          rooms,
          tasks,
          storageKey,
          startAtDeal: dealMode,
          useSaved: false,
        })
      : startingWizardState({
          household,
          rooms,
          tasks,
          storageKey,
          duplicateRoomId,
          useSaved: false,
        }),
  );
  const [restored, setRestored] = useState(false);
  const [showAllAreas, setShowAllAreas] = useState(false);
  const [step, setStep] = useState<number>(initial.step);
  const [activeRoomKey, setActiveRoomKey] = useState<string | null>(initial.activeRoomKey);
  const [addingArea, setAddingArea] = useState(initial.addingArea);
  const [selectedRooms, setSelectedRooms] = useState<WizardRoom[]>(initial.selectedRooms);
  const [draftTasks, setDraftTasks] = useState<DraftTask[]>(initial.draftTasks);
  const [customRoomName, setCustomRoomName] = useState("");
  const [customRoomEmoji, setCustomRoomEmoji] = useState("");
  const [addMode, setAddMode] = useState<"new" | "duplicate">("new");
  const [duplicateSource, setDuplicateSource] = useState("");
  const [duplicateName, setDuplicateName] = useState("");
  const [taskTitle, setTaskTitle] = useState("");
  const taskTitleInputRef = useRef<HTMLInputElement>(null);
  const [taskCategory, setTaskCategory] = useState<TaskCategory>("cleaning");
  const [taskEffort, setTaskEffort] = useState<EffortLevel>(2);
  const [taskDuration, setTaskDuration] = useState(15);
  const [taskInterval, setTaskInterval] = useState(1);
  const [taskUnit, setTaskUnit] = useState<FrequencyUnit>("week");
  const [assignments, setAssignments] = useState<Record<string, string[]>>(initial.assignments);
  const [includeKids, setIncludeKids] = useState(initial.includeKids);
  const [deckOrder, setDeckOrder] = useState<string[]>([]);
  const [setAsideIds, setSetAsideIds] = useState<string[]>([]);
  const [dealHistory, setDealHistory] = useState<string[]>([]);
  const [turn, setTurn] = useState(0);
  const [wizardError, setWizardError] = useState<string | null>(null);
  const [expandedSuggestionRooms, setExpandedSuggestionRooms] = useState<
    string[]
  >([]);
  const [state, formAction, pending] = useActionState<ActionState, FormData>(
    saveRoomSetupAction,
    null,
  );

  // Avoid reading localStorage during the first render: the server has no
  // draft, so hydrating from a different saved state breaks the wizard. Load
  // any saved draft after mount and only then start persisting changes back.
  useEffect(() => {
    const restoredState =
      reviewMode || dealMode
        ? startingReviewState({
            rooms,
            tasks,
            storageKey,
            startAtDeal: dealMode,
            useSaved: true,
          })
        : startingWizardState({
            household,
            rooms,
            tasks,
            storageKey,
            duplicateRoomId,
            useSaved: true,
          });
    /* eslint-disable react-hooks/set-state-in-effect -- restore the local draft once after hydration */
    setSelectedRooms(restoredState.selectedRooms);
    setDraftTasks(restoredState.draftTasks);
    setAssignments(restoredState.assignments);
    setActiveRoomKey(restoredState.activeRoomKey);
    setAddingArea(restoredState.addingArea);
    setStep(restoredState.step);
    setIncludeKids(restoredState.includeKids);
    setRestored(true);
    /* eslint-enable react-hooks/set-state-in-effect */
  }, [dealMode, duplicateRoomId, household, reviewMode, rooms, storageKey, tasks]);

  useEffect(() => {
    if (!restored) return;
    try {
      localStorage.setItem(
        storageKey,
        JSON.stringify({
          selectedRooms,
          draftTasks,
          assignments,
          activeRoomKey,
          step,
          includeKids,
        }),
      );
    } catch {
      // Ignore storage errors.
    }
  }, [
    restored,
    storageKey,
    selectedRooms,
    draftTasks,
    assignments,
    activeRoomKey,
    step,
    includeKids,
  ]);

  useEffect(() => {
    if (duplicateRoomId) window.history.replaceState(null, "", "/app/setup");
  }, [duplicateRoomId]);

  const adults = members.filter(
    (member) => member.role === "admin" || member.role === "adult",
  );
  const kids = members.filter((member) => member.role === "child");
  const players = includeKids ? [...adults, ...kids] : adults;
  const selectedDraftTasks = draftTasks.filter(
    (task) => task.selected && task.title.trim().length > 0,
  );
  const currentPlayer = players.length ? players[turn % players.length] : null;
  const currentRoom =
    selectedRooms.find((room) => room.key === activeRoomKey) ??
    selectedRooms[0] ??
    null;
  const currentRoomIndex = currentRoom
    ? selectedRooms.findIndex((room) => room.key === currentRoom.key)
    : -1;
  const hasPreviousArea = currentRoomIndex > 0;
  const hasNextArea =
    currentRoomIndex >= 0 && currentRoomIndex < selectedRooms.length - 1;

  const takenNames = new Set([
    ...existingNames,
    ...selectedRooms.map((room) => room.name.trim().toLowerCase()),
  ]);
  // Show all suggestions so households can add multiple instances (e.g. two bathrooms).
  const availableSuggestions = ROOM_SUGGESTIONS;
  const featuredSuggestions = FEATURED_AREA_KEYS.map((key) =>
    availableSuggestions.find((room) => room.key === key),
  ).filter((room): room is (typeof availableSuggestions)[number] => Boolean(room));
  const visibleSuggestions = showAllAreas ? availableSuggestions : featuredSuggestions;

  const addSuggestionRoom = (suggestionKey: string) => {
    const taken = new Set([
      ...existingNames,
      ...selectedRooms.map((room) => room.name.trim().toLowerCase()),
    ]);
    const room = suggestionRoom(suggestionKey, taken);
    if (!room) return;
    const newTasks = tasksForRoom(room);
    setSelectedRooms((current) => [...current, room]);
    setDraftTasks((current) => [...current, ...newTasks]);
    setActiveRoomKey(room.key);
    setAddingArea(false);
    setWizardError(null);
  };

  const renameRoom = (key: string, name: string) => {
    setSelectedRooms((current) =>
      current.map((room) => (room.key === key ? { ...room, name } : room)),
    );
  };

  const duplicateSelectedRoom = (room: WizardRoom) => {
    const key = `copy-${room.key}-${Date.now()}`;
    const sourceDrafts = draftTasks.filter((task) => task.roomKey === room.key);
    const sourceAssignments = Object.fromEntries(
      sourceDrafts
        .filter((task) => (assignments[task.id] ?? []).length > 0)
        .map((task) => [task.id, assignments[task.id]]),
    );
    const copy = copyDrafts(sourceDrafts, sourceAssignments, key);

    const nextRoom: WizardRoom = {
      key,
      name: copyName(room.name, takenNames),
      emoji: room.emoji,
      suggestionKey:
        room.suggestionKey ?? suggestionForRoomName(room.name)?.key ?? undefined,
      custom: true,
    };
    setSelectedRooms((current) => [...current, nextRoom]);
    setDraftTasks((current) => [...current, ...copy.tasks]);
    setAssignments((current) => ({ ...current, ...copy.assignments }));
    setActiveRoomKey(key);
    setAddingArea(false);
    setWizardError(null);
  };

  const addCustomRoom = () => {
    const name = customRoomName.trim();
    if (!name) {
      setWizardError("Give the area a name first.");
      return;
    }
    if (takenNames.has(name.toLowerCase())) {
      setWizardError("That area is already in the house.");
      return;
    }
    const key = `custom-${Date.now()}`;
    setSelectedRooms((current) => [
      ...current,
      {
        key,
        name,
        emoji: customRoomEmoji.trim(),
        custom: true,
      },
    ]);
    setActiveRoomKey(key);
    setAddingArea(false);
    setCustomRoomName("");
    setCustomRoomEmoji("");
    setWizardError(null);
  };

  const loadExistingRoom = (roomId: string) => {
    const source = rooms.find((room) => room.id === roomId);
    if (!source) return;
    if (selectedRooms.some((room) => room.existingRoomId === roomId)) {
      setActiveRoomKey(`existing-${roomId}`);
      setAddingArea(false);
      return;
    }
    const key = `existing-${roomId}`;
    const roomTasks = tasks
      .filter((task) => task.room_id === source.id)
      .map((task, index) => ({
        ...copiedTaskFromTask(task, key, index),
        id: `existing-task-${task.id}`,
        taskId: task.id,
      }));
    setSelectedRooms((current) => [
      ...current,
      {
        key,
        name: source.name,
        emoji: source.emoji,
        suggestionKey: savedRoomSuggestionKey(source) ?? undefined,
        existingRoomId: source.id,
      },
    ]);
    setDraftTasks((current) => [...current, ...roomTasks]);
    // Pre-fill assignments from existing assignees.
    setAssignments((current) => {
      const next = { ...current };
      for (const task of tasks.filter((t) => t.room_id === source.id)) {
        const draftId = `existing-task-${task.id}`;
        const assigneeIds = (task.assignees ?? []).map((member) => member.id);
        if (assigneeIds.length > 0) next[draftId] = assigneeIds;
      }
      return next;
    });
    setActiveRoomKey(key);
    setAddingArea(false);
    setWizardError(null);
  };

  const addDuplicateRoom = () => {
    const source = rooms.find((room) => room.id === duplicateSource);
    if (!source) {
      setWizardError("Pick the area you want to copy.");
      return;
    }
    const name = duplicateName.trim() || `${source.name} copy`;
    if (takenNames.has(name.toLowerCase())) {
      setWizardError("That area is already in the house.");
      return;
    }
    const key = `dup-${Date.now()}`;
    const copy = draftsFromSavedArea(
      tasks.filter((task) => task.room_id === source.id),
      key,
    );

    setSelectedRooms((current) => [
      ...current,
      {
        key,
        name,
        emoji: source.emoji,
        suggestionKey: savedRoomSuggestionKey(source) ?? undefined,
        custom: true,
      },
    ]);
    setDraftTasks((current) => [...current, ...copy.drafts]);
    setAssignments((current) => ({ ...current, ...copy.assignments }));
    setActiveRoomKey(key);
    setAddingArea(false);
    setDuplicateSource("");
    setDuplicateName("");
    setWizardError(null);
  };

  const removeArea = (room: WizardRoom) => {
    const index = selectedRooms.findIndex((item) => item.key === room.key);
    const remaining = selectedRooms.filter((item) => item.key !== room.key);
    setSelectedRooms(remaining);
    setDraftTasks((current) =>
      current.filter((task) => task.roomKey !== room.key),
    );
    if (remaining.length === 0) {
      setActiveRoomKey(null);
      setAddingArea(true);
    } else {
      setActiveRoomKey(
        remaining[Math.min(index, remaining.length - 1)].key,
      );
      setAddingArea(false);
    }
    setWizardError(null);
  };

  const goToPreviousArea = () => {
    if (!hasPreviousArea) return;
    setActiveRoomKey(selectedRooms[currentRoomIndex - 1].key);
    setAddingArea(false);
    setWizardError(null);
  };

  const goToNextArea = () => {
    if (!hasNextArea) return;
    setActiveRoomKey(selectedRooms[currentRoomIndex + 1].key);
    setAddingArea(false);
    setWizardError(null);
  };

  const goToDeal = () => {
    setWizardError(null);
    if (selectedDraftTasks.length === 0) {
      setWizardError("Keep at least one task on the table.");
      return;
    }
    // Keep who already has each job so existing assignments survive the
    // round trip. Jobs that are not selected any more drop out of the deal.
    const selectedIds = new Set(selectedDraftTasks.map((task) => task.id));
    setAssignments((current) =>
      Object.fromEntries(
        Object.entries(current).filter(([id]) => selectedIds.has(id)),
      ),
    );
    setSetAsideIds([]);
    setDealHistory([]);
    setDeckOrder(selectedDraftTasks.map((task) => task.id));
    setTurn(0);
    setStep(1);
  };

  const backToAreas = () => {
    setWizardError(null);
    setActiveRoomKey((current) => current ?? selectedRooms[0]?.key ?? null);
    setAddingArea(false);
    setStep(0);
  };

  const skipAllSuggestedTasks = () => {
    if (!currentRoom) return;
    setDraftTasks((current) =>
      current.map((task) =>
        task.roomKey === currentRoom.key ? { ...task, selected: false } : task,
      ),
    );
  };

  const updateTask = (id: string, patch: Partial<DraftTask>) => {
    setDraftTasks((current) =>
      current.map((task) => (task.id === id ? { ...task, ...patch } : task)),
    );
  };

  const addCustomTask = () => {
    const title = taskTitle.trim();
    if (!title || !currentRoom) {
      setWizardError("Name the task first.");
      return;
    }
    setDraftTasks((current) => [
      ...current,
      {
        id: `custom-${Date.now()}-${current.length}`,
        roomKey: currentRoom.key,
        title,
        notes: null,
        category: taskCategory,
        points: pointsForEffortMinutes(taskEffort, taskDuration),
        durationMinutes: taskDuration,
        interval: taskInterval,
        unit: taskUnit,
        selected: true,
        state: 60,
        custom: true,
      },
    ]);
    setTaskTitle("");
    setWizardError(null);
    // Keep the cursor in the new-task field so another job can be added
    // straight away without hunting back down the page.
    window.requestAnimationFrame(() => {
      taskTitleInputRef.current?.focus();
      taskTitleInputRef.current?.scrollIntoView({ block: "nearest" });
    });
  };

  const pickedCount = (memberId: string) =>
    selectedDraftTasks.filter((task) =>
      (assignments[task.id] ?? []).includes(memberId),
    ).length;

  const setAsideSet = new Set(setAsideIds);
  const unassignedTasks = selectedDraftTasks.filter(
    (task) =>
      (assignments[task.id] ?? []).length === 0 && !setAsideSet.has(task.id),
  );
  const orderIndex = new Map(deckOrder.map((id, idx) => [id, idx]));
  const deck = [...unassignedTasks].sort((a, b) => {
    const idxA = orderIndex.get(a.id) ?? Number.MAX_SAFE_INTEGER;
    const idxB = orderIndex.get(b.id) ?? Number.MAX_SAFE_INTEGER;
    return idxA - idxB;
  });
  const topCard = deck[0] ?? null;

  const dealCardTo = (taskId: string, memberId: string) => {
    setAssignments((current) => ({
      ...current,
      [taskId]: [memberId],
    }));
    setDealHistory((current) => [...current, taskId]);
    setTurn((current) => current + 1);
    setWizardError(null);
  };

  const skipToBottom = (taskId: string) => {
    setDeckOrder((current) => {
      const base =
        current.length > 0
          ? current
          : selectedDraftTasks.map((task) => task.id);
      return [...base.filter((id) => id !== taskId), taskId];
    });
    setWizardError(null);
  };

  const leaveUnassigned = (taskId: string) => {
    setSetAsideIds((current) =>
      current.includes(taskId) ? current : [...current, taskId],
    );
    setDealHistory((current) => [...current, taskId]);
    setWizardError(null);
  };

  const undoLastDeal = () => {
    const lastId = dealHistory[dealHistory.length - 1];
    if (!lastId) return;
    const wasAssigned = (assignments[lastId] ?? []).length > 0;
    setDealHistory((current) => current.slice(0, -1));
    setAssignments((current) => {
      const next = { ...current };
      delete next[lastId];
      return next;
    });
    setSetAsideIds((current) => current.filter((id) => id !== lastId));
    setDeckOrder((current) => [
      lastId,
      ...current.filter((id) => id !== lastId),
    ]);
    if (wasAssigned) {
      setTurn((current) => Math.max(0, current - 1));
    }
    setWizardError(null);
  };

  const shuffleDeck = () => {
    const shuffled = shuffleIds(deck.map((task) => task.id));
    setDeckOrder((current) => [
      ...shuffled,
      ...current.filter((id) => !shuffled.includes(id)),
    ]);
    setWizardError(null);
  };

  const toggleIncludeKids = () => {
    setIncludeKids((current) => {
      const next = !current;
      if (!next && kids.length > 0) {
        const kidIds = new Set(kids.map((kid) => kid.id));
        setAssignments((prev) => {
          const updated: Record<string, string[]> = {};
          for (const [taskId, assigneeIds] of Object.entries(prev)) {
            const kept = assigneeIds.filter((id) => !kidIds.has(id));
            if (kept.length > 0) updated[taskId] = kept;
          }
          return updated;
        });
      }
      return next;
    });
    setTurn(0);
    setWizardError(null);
  };

  const returnCard = (taskId: string) => {
    setAssignments((current) => {
      const next = { ...current };
      delete next[taskId];
      return next;
    });
    setSetAsideIds((current) => current.filter((id) => id !== taskId));
    setDeckOrder((current) => [
      taskId,
      ...current.filter((id) => id !== taskId),
    ]);
  };

  const resetDeal = () => {
    setAssignments({});
    setSetAsideIds([]);
    setDealHistory([]);
    setDeckOrder(selectedDraftTasks.map((task) => task.id));
    setTurn(0);
    setWizardError(null);
  };

  const autoDeal = () => {
    if (players.length === 0) return;
    setAssignments((current) => {
      const next = { ...current };
      let index = turn;
      for (const task of deck) {
        const player = players[index % players.length];
        next[task.id] = [player.id];
        index += 1;
      }
      return next;
    });
    setWizardError(null);
  };

  // Only the first setup starts with a ready-made first area. Saving should
  // never be blocked by a household having only one task or an unassigned
  // player: people can add more later from the areas page.
  const hasSelectedTask = selectedDraftTasks.length > 0;
  const nameConflictKeys = roomNameConflicts(selectedRooms, rooms);
  const hasNameConflict = nameConflictKeys.size > 0;
  const canFinish = hasSelectedTask && !hasNameConflict;

  const includedExistingRoomIds = new Set(
    selectedRooms
      .map((room) => room.existingRoomId)
      .filter((id): id is string => Boolean(id)),
  );
  const removedTaskIds = reviewMode
    ? tasks
        .filter(
          (task) =>
            Boolean(task.room_id) &&
            includedExistingRoomIds.has(task.room_id as string) &&
            !selectedDraftTasks.some((draft) => draft.taskId === task.id),
        )
        .map((task) => task.id)
    : [];
  const payload: RoomSetupPayload = {
    rooms: selectedRooms
      .map((room) => ({
        ...(room.existingRoomId ? { roomId: room.existingRoomId } : {}),
        name: room.name,
        emoji: room.emoji,
        suggestionKey:
          room.suggestionKey ?? suggestionForRoomName(room.name)?.key ?? null,
        tasks: selectedDraftTasks
          .filter((task) => task.roomKey === room.key)
          .map((task) => ({
            ...(task.taskId ? { taskId: task.taskId } : {}),
            title: task.title,
            notes: task.notes,
            category: task.category,
            points: task.points,
            durationMinutes: task.durationMinutes,
            frequencyInterval: task.interval,
            frequencyUnit: task.unit,
            stage: 1 as const,
            assigneeIds: assignments[task.id] ?? [],
            lastCompletedAt: task.taskId
              ? undefined
              : stateToLastCompleted(task.state, task.interval, task.unit),
          })),
      }))
      .filter((room) => room.tasks.length > 0),
    ...(reviewMode ? { removedTaskIds } : {}),
  };

  const roomById = new Map(selectedRooms.map((room) => [room.key, room]));

  return (
    <div className="rounded-[26px] border border-line bg-paper shadow-soft">
      <div className="flex flex-col gap-4 border-b border-line px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-teal">
            {dealMode ? "Assign tasks" : reviewMode ? "Rhythm check" : "Area setup"}
          </p>
          <p className="mt-0.5 font-display text-lg font-medium tracking-[-0.02em] text-deep">
            {STEPS[step]}
          </p>
        </div>
        <StepDots step={step} />
      </div>

      <div className="px-5 py-5 sm:px-6">
        {wizardError && (
          <p
            role="alert"
            className="mb-4 rounded-xl bg-[#f7eae5] px-3.5 py-2.5 text-[12px] text-[#98543f]"
          >
            {wizardError}
          </p>
        )}
        {state?.error && (
          <p
            role="alert"
            className="mb-4 rounded-xl bg-[#f7eae5] px-3.5 py-2.5 text-[12px] text-[#98543f]"
          >
            {state.error}
          </p>
        )}

        {step === 0 && (
          <div className="space-y-5">
            {addingArea || !currentRoom ? (
              <div className="space-y-4">
                <div>
                  <h2 className="font-display text-2xl font-medium tracking-[-0.03em] text-deep">
                    Add the next area
                  </h2>
                  <p className="mt-1.5 text-[12px] leading-5 text-muted">
                    Pick a suggested area, or make your own.
                  </p>
                </div>

                {rooms.filter((room) => !selectedRooms.some((selected) => selected.existingRoomId === room.id)).length > 0 && (
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted">
                      Edit an existing area
                    </p>
                    <div className="mt-2 grid gap-1.5 sm:grid-cols-2 lg:grid-cols-3">
                      {rooms
                        .filter((room) => !selectedRooms.some((selected) => selected.existingRoomId === room.id))
                        .map((room) => (
                          <button
                            key={room.id}
                            type="button"
                            onClick={() => loadExistingRoom(room.id)}
                            className="flex items-center gap-2 rounded-xl border border-line bg-paper px-3 py-2 text-left text-[12px] font-semibold text-deep transition-colors hover:border-seaglass hover:bg-wash"
                          >
                            <span className="text-base" aria-hidden="true">
                              <AppEmoji
                                emoji={room.emoji || "🏠"}
                                fallback={room.name.trim().charAt(0).toUpperCase() || "H"}
                              />
                            </span>
                            <span className="min-w-0 truncate">{room.name}</span>
                          </button>
                        ))}
                    </div>
                    <p className="mt-1.5 text-[10px] text-muted">
                      Reopen a configured area to edit its tasks and details.
                    </p>
                  </div>
                )}

                {availableSuggestions.length > 0 && (
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted">
                      Suggested areas
                    </p>
                    <div className="mt-2 grid gap-1.5 sm:grid-cols-2 lg:grid-cols-3">
                      {visibleSuggestions.map((suggestion) => (
                        <button
                          key={suggestion.key}
                          type="button"
                          onClick={() => addSuggestionRoom(suggestion.key)}
                          className="flex items-center gap-2 rounded-xl border border-line bg-paper px-3 py-2 text-left text-[12px] font-semibold text-deep transition-colors hover:border-seaglass hover:bg-wash"
                        >
                          <span className="text-base" aria-hidden="true">
                            <AppEmoji emoji={suggestion.emoji} />
                          </span>
                          <span className="min-w-0 truncate">
                            {suggestion.name}
                          </span>
                          {takenNames.has(suggestion.name.trim().toLowerCase()) && (
                            <span className="ml-auto shrink-0 text-[10.5px] font-medium text-muted">add another</span>
                          )}
                        </button>
                      ))}
                    </div>
                    {availableSuggestions.length > featuredSuggestions.length && (
                      <button
                        type="button"
                        onClick={() => setShowAllAreas((value) => !value)}
                        className="mt-2 text-[10.5px] font-semibold text-teal underline-offset-2 hover:underline"
                        aria-expanded={showAllAreas}
                      >
                        {showAllAreas
                          ? "Show fewer suggested areas"
                          : `Show all ${availableSuggestions.length} suggested areas`}
                      </button>
                    )}
                  </div>
                )}

                <div className="rounded-3xl border border-dashed border-seaglass bg-wash/50 p-4">
                  <div className="inline-flex rounded-full border border-line bg-paper p-0.5">
                    {(
                      [
                        ["new", "New area"],
                        ["duplicate", "Duplicate existing"],
                      ] as const
                    ).map(([value, label]) => (
                      <button
                        key={value}
                        type="button"
                        onClick={() => setAddMode(value)}
                        className={cn(
                          "min-h-11 rounded-full px-3.5 text-[11.5px] font-semibold transition-colors sm:min-h-9",
                          addMode === value
                            ? "bg-deep text-white"
                            : "text-muted hover:text-deep",
                        )}
                        aria-pressed={addMode === value}
                      >
                        {label}
                      </button>
                    ))}
                  </div>

                  {addMode === "new" ? (
                    <div className="mt-3 space-y-2">
                      <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-muted">
                        Emoji — optional
                      </p>
                      <div className="flex flex-wrap gap-1">
                        <button
                          type="button"
                          onClick={() => setCustomRoomEmoji("")}
                          className={cn(
                            "h-11 rounded-lg border px-3 text-[11.5px] font-semibold transition-colors sm:h-9",
                            customRoomEmoji === ""
                              ? "border-deep bg-deep text-white"
                              : "border-line bg-paper text-muted hover:border-seaglass hover:text-deep",
                          )}
                          aria-pressed={customRoomEmoji === ""}
                        >
                          No emoji
                        </button>
                        {ROOM_EMOJIS.slice(0, 10).map((emoji) => (
                          <button
                            key={emoji}
                            type="button"
                            onClick={() => setCustomRoomEmoji(emoji)}
                            className={cn(
                              "flex h-11 w-11 items-center justify-center rounded-lg border text-base transition-colors sm:h-9 sm:w-9",
                              customRoomEmoji === emoji
                                ? "border-deep bg-deep"
                                : "border-line bg-paper hover:border-seaglass",
                            )}
                            aria-label={`Use ${emoji}`}
                            title={`Use ${emoji}`}
                          >
                            {emoji}
                          </button>
                        ))}
                      </div>
                      <input
                        value={customRoomEmoji}
                        onChange={(event) => setCustomRoomEmoji(event.target.value)}
                        maxLength={12}
                        placeholder="Type any emoji (or leave empty)"
                        className={cn(inputClass, "h-11 w-full text-center text-base sm:h-9 sm:w-48")}
                        aria-label="Custom area emoji"
                        aria-describedby="setup-emoji-hint"
                      />
                      <p id="setup-emoji-hint" className="text-[10px] leading-4 text-muted">
                        Tap an emoji to choose it, or type your own. “No emoji” is fine.
                      </p>
                      <div className="flex gap-2">
                        <input
                          value={customRoomName}
                          onChange={(event) => setCustomRoomName(event.target.value)}
                          placeholder="e.g. Childcare"
                          className={cn(inputClass, "h-9 flex-1")}
                          aria-label="New area name"
                        />
                        <Button
                          type="button"
                          size="sm"
                          variant="secondary"
                          onClick={addCustomRoom}
                          disabled={!customRoomName.trim()}
                        >
                          <Plus className="h-3.5 w-3.5" />
                          Add
                        </Button>
                      </div>
                    </div>
                  ) : (
                    <div className="mt-3 space-y-2">
                      <select
                        value={duplicateSource}
                        onChange={(event) => {
                          const id = event.target.value;
                          setDuplicateSource(id);
                          const source = rooms.find((room) => room.id === id);
                          setDuplicateName(source ? `${source.name} copy` : "");
                        }}
                        className={cn(selectClass, "h-9 py-0")}
                        aria-label="Area to copy"
                      >
                        <option value="">Choose an area to copy</option>
                        {rooms.map((room) => (
                          <option key={room.id} value={room.id}>
                            <AppEmoji
                              emoji={room.emoji}
                              fallback={room.name.trim().charAt(0).toUpperCase()}
                            />{" "}
                            {room.name}
                          </option>
                        ))}
                      </select>
                      <div className="flex gap-2">
                        <input
                          value={duplicateName}
                          onChange={(event) => setDuplicateName(event.target.value)}
                          placeholder="e.g. Second bedroom"
                          className={cn(inputClass, "h-9 flex-1")}
                          aria-label="Name for the copied area"
                        />
                        <Button
                          type="button"
                          size="sm"
                          variant="secondary"
                          onClick={addDuplicateRoom}
                          disabled={rooms.length === 0}
                        >
                          <Plus className="h-3.5 w-3.5" />
                          Add
                        </Button>
                      </div>
                    </div>
                  )}
                </div>

                {selectedRooms.length > 0 && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => setAddingArea(false)}
                  >
                    <ArrowLeft className="h-4 w-4" />
                    Back to {currentRoom?.name}
                  </Button>
                )}
              </div>
            ) : (
              <div className="space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2">
                    <span className="text-lg" aria-hidden="true">
                      <AppEmoji
                        emoji={currentRoom.emoji}
                        fallback={currentRoom.name.trim().charAt(0).toUpperCase()}
                      />
                    </span>
                    <input
                      value={currentRoom.name}
                      onChange={(event) => renameRoom(currentRoom.key, event.target.value)}
                      className="min-w-0 rounded-md border border-transparent bg-transparent px-1 py-0.5 font-display text-xl font-medium tracking-[-0.02em] text-deep transition-colors hover:border-line hover:bg-wash/50 focus:border-seaglass focus:bg-wash focus:outline-none"
                      aria-label={`Rename ${currentRoom.name}`}
                      placeholder="Area name"
                    />
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] text-muted">
                      Area {currentRoomIndex + 1} of {selectedRooms.length}
                    </span>
                    <button
                      type="button"
                      onClick={() => duplicateSelectedRoom(currentRoom)}
                      className="tap-target inline-flex min-h-9 items-center rounded-md px-2.5 text-[11px] font-semibold text-muted hover:bg-mist hover:text-deep"
                      aria-label={`Copy ${currentRoom.name}`}
                    >
                      Copy
                    </button>
                    {!reviewMode && (
                      <button
                        type="button"
                        onClick={() => removeArea(currentRoom)}
                        className="tap-target flex h-9 w-9 items-center justify-center rounded-md text-muted hover:bg-mist hover:text-deep"
                        aria-label={`Remove ${currentRoom.name}`}
                        title="Remove area"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    )}
                  </div>
                </div>

                {nameConflictKeys.has(currentRoom.key) && (
                  <p role="alert" className="text-[11px] font-medium text-clay">
                    Another area already uses this name. Give this one a different name.
                  </p>
                )}

                <p className="text-[12px] leading-5 text-muted">
                  {reviewMode
                    ? "Walk this area: untick anything that no longer fits, tick next suggestions to add, or add your own."
                    : "Tick the tasks you want to start with in this area."}
                </p>

                {(() => {
                  const tasks = draftTasks.filter(
                    (task) => task.roomKey === currentRoom.key,
                  );
                  if (!reviewMode) {
                    return (
                      <section className="rounded-3xl border border-line bg-wash/50 p-2 sm:p-2.5">
                        <div className="flex flex-wrap items-center justify-between gap-2 px-2 pb-2 pt-1">
                          <p className="text-[10px] leading-4 text-muted">
                            Untick any suggested task you don’t want to start with.
                          </p>
                          <button
                            type="button"
                            onClick={skipAllSuggestedTasks}
                            className="inline-flex min-h-11 shrink-0 items-center rounded-lg border border-line bg-paper px-3 text-[11px] font-semibold text-muted transition-colors hover:border-seaglass hover:text-deep sm:min-h-9"
                          >
                            Skip all suggested tasks in this area
                          </button>
                        </div>
                        {tasks.length === 0 ? (
                          <p className="rounded-xl bg-paper px-3 py-2 text-[11px] text-muted">
                            No suggested tasks yet. Add one below.
                          </p>
                        ) : (
                          <div className="space-y-0.5">
                            {tasks.map((task) => (
                              <SetupTaskRow
                                key={task.id}
                                task={task}
                                onUpdate={(patch) => updateTask(task.id, patch)}
                                onRemove={() =>
                                  setDraftTasks((current) =>
                                    current.filter((item) => item.id !== task.id),
                                  )
                                }
                              />
                            ))}
                          </div>
                        )}
                      </section>
                    );
                  }

                  const keptTasks = tasks.filter(
                    (task) => Boolean(task.taskId) || task.stage === undefined,
                  );
                  const suggestions = tasks.filter(
                    (task) => !task.taskId && task.stage !== undefined,
                  );
                  const stages = ([1, 2, 3] as const)
                    .map((stage) => ({
                      stage,
                      items: suggestions.filter((task) => task.stage === stage),
                    }))
                    .filter((group) => group.items.length > 0);
                  const expanded = expandedSuggestionRooms.includes(
                    currentRoom.key,
                  );
                  const visibleStages = expanded
                    ? stages
                    : stages.slice(0, 1);
                  const hiddenCount =
                    suggestions.length -
                    visibleStages.reduce(
                      (sum, group) => sum + group.items.length,
                      0,
                    );
                  const toggleExpanded = () =>
                    setExpandedSuggestionRooms((current) =>
                      current.includes(currentRoom.key)
                        ? current.filter((key) => key !== currentRoom.key)
                        : [...current, currentRoom.key],
                    );

                  return (
                    <>
                      <section className="rounded-3xl border border-line bg-wash/50 p-2 sm:p-2.5">
                        <div className="px-2 pb-2 pt-1">
                          <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted">
                            Already in {currentRoom.name}
                          </p>
                          <p className="mt-1 text-[10px] leading-4 text-muted">
                            Untick anything that no longer fits. Existing
                            assignments stay unless you deal them differently.
                          </p>
                        </div>
                        {keptTasks.length === 0 ? (
                          <p className="mx-2 mb-2 rounded-xl bg-paper px-3 py-2 text-[11px] text-muted">
                            No tasks kept in this room yet. Tick a suggestion
                            below or add your own.
                          </p>
                        ) : (
                          <div className="space-y-0.5">
                            {keptTasks.map((task) => (
                              <SetupTaskRow
                                key={task.id}
                                task={task}
                                onUpdate={(patch) => updateTask(task.id, patch)}
                                onRemove={() =>
                                  setDraftTasks((current) =>
                                    current.filter((item) => item.id !== task.id),
                                  )
                                }
                              />
                            ))}
                          </div>
                        )}
                      </section>

                      <section className="rounded-3xl border border-line bg-paper p-2 sm:p-2.5">
                        <div className="px-2 pb-2 pt-1">
                          <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-teal">
                            What to layer in next
                          </p>
                          <p className="mt-1 text-[10px] leading-4 text-muted">
                            Tick any next task that would make this room feel
                            lighter. You can expand to see the rest.
                          </p>
                        </div>
                        {stages.length === 0 ? (
                          <p className="mx-2 mb-2 rounded-xl bg-wash px-3 py-2 text-[11px] text-muted">
                            Every suggested task for this area is already in
                            the room.
                          </p>
                        ) : (
                          <div className="space-y-3">
                            {visibleStages.map((group) => (
                              <div key={group.stage}>
                                <div className="flex flex-wrap items-baseline justify-between gap-2 px-2 pb-1">
                                  <p className="text-[10.5px] font-semibold uppercase tracking-[0.12em] text-muted">
                                    {STAGE_META[group.stage].label}
                                  </p>
                                  <p className="text-[10px] text-muted">
                                    {STAGE_META[group.stage].description}
                                  </p>
                                </div>
                                <div className="space-y-0.5">
                                  {group.items.map((task) => (
                                    <SetupTaskRow
                                      key={task.id}
                                      task={task}
                                      onUpdate={(patch) =>
                                        updateTask(task.id, patch)
                                      }
                                      onRemove={() =>
                                        setDraftTasks((current) =>
                                          current.filter(
                                            (item) => item.id !== task.id,
                                          ),
                                        )
                                      }
                                    />
                                  ))}
                                </div>
                              </div>
                            ))}
                            {hiddenCount > 0 && (
                              <button
                                type="button"
                                onClick={toggleExpanded}
                                className="mx-2 inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-line bg-wash px-3 text-[11px] font-semibold text-teal transition-colors hover:border-seaglass hover:bg-mist sm:min-h-9"
                                aria-expanded={expanded}
                              >
                                <ChevronDown
                                  className={cn(
                                    "h-3.5 w-3.5 transition-transform",
                                    expanded && "rotate-180",
                                  )}
                                  aria-hidden="true"
                                />
                                {expanded
                                  ? "Show just what to layer in next"
                                  : `Show all remaining suggestions (${hiddenCount} more)`}
                              </button>
                            )}
                            {expanded && stages.length > 1 && (
                              <div className="px-2">
                                <button
                                  type="button"
                                  onClick={toggleExpanded}
                                  className="text-[10.5px] font-semibold text-teal underline-offset-2 hover:underline"
                                >
                                  Show fewer suggestions
                                </button>
                              </div>
                            )}
                          </div>
                        )}
                      </section>
                    </>
                  );
                })()}

                <div className="rounded-2xl border border-dashed border-seaglass bg-wash/50 p-4">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted">
                    Add a task in {currentRoom.name}
                  </p>
                  <div className="mt-2 flex gap-2">
                    <input
                      ref={taskTitleInputRef}
                      value={taskTitle}
                      onChange={(event) => setTaskTitle(event.target.value)}
                      placeholder="What needs doing?"
                      className={cn(inputClass, "h-9 flex-1")}
                      aria-label="New task title"
                    />
                    <Button type="button" size="sm" variant="secondary" onClick={addCustomTask} disabled={!taskTitle.trim()}>
                      <Plus className="h-3.5 w-3.5" />
                      Add task
                    </Button>
                  </div>
                  <div className="mt-2 grid gap-2 sm:grid-cols-[1fr_1fr_1fr_1.2fr]">
                    <select
                      value={taskCategory}
                      onChange={(event) =>
                        setTaskCategory(event.target.value as TaskCategory)
                      }
                      className={cn(selectClass, "h-9 py-0")}
                      aria-label="Category"
                    >
                      {CATEGORY_ORDER.map((category) => (
                        <option key={category} value={category}>
                          <AppEmoji emoji={CATEGORY_META[category].emoji} />{" "}
                          {CATEGORY_META[category].label}
                        </option>
                      ))}
                    </select>
                    <label className="flex h-9 items-center gap-1 rounded-xl border border-line bg-paper px-2 text-[11px] text-muted">
                      <span className="font-medium">Effort</span>
                      <select
                        value={taskEffort}
                        onChange={(event) => setTaskEffort(Number(event.target.value) as EffortLevel)}
                        className="bg-transparent text-[11px] font-semibold text-deep focus:outline-none"
                        aria-label="New task effort"
                      >
                        <option value={1}>Light</option>
                        <option value={2}>Medium</option>
                        <option value={3}>Heavy</option>
                      </select>
                    </label>
                    <label className="flex h-9 items-center gap-1 rounded-xl border border-line bg-paper px-2 text-[11px] text-muted">
                      <Clock className="h-3 w-3" />
                      <input
                        type="number"
                        min={1}
                        max={1440}
                        value={taskDuration}
                        onChange={(event) =>
                          setTaskDuration(Number(event.target.value) || 1)
                        }
                        className="w-12 bg-transparent text-center font-semibold text-deep focus:outline-none"
                        aria-label="New task minutes"
                      />
                      min
                    </label>
                    <FrequencyEditor
                      interval={taskInterval}
                      unit={taskUnit}
                      onChange={(interval, unit) => {
                        setTaskInterval(interval ?? 1);
                        setTaskUnit(unit ?? "week");
                      }}
                    />
                  </div>
                </div>

                <div className="flex flex-col-reverse gap-2 border-t border-line pt-4 sm:flex-row sm:items-center sm:justify-between">
                  <Button
                    type="button"
                    variant="ghost"
                    onClick={goToPreviousArea}
                    disabled={!hasPreviousArea}
                  >
                    <ArrowLeft className="h-4 w-4" />
                    Previous area
                  </Button>
                  <div className="flex flex-wrap items-center justify-end gap-2">
                    <Button
                      type="button"
                      variant="ghost"
                      onClick={() => {
                        taskTitleInputRef.current?.scrollIntoView({
                          block: "center",
                        });
                        taskTitleInputRef.current?.focus();
                        setWizardError(null);
                      }}
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Add another task
                    </Button>
                    <Button
                      type="button"
                      variant="secondary"
                      onClick={() => {
                        setAddingArea(true);
                        setWizardError(null);
                      }}
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Add another area
                    </Button>
                    <Button
                      type="button"
                      onClick={hasNextArea ? goToNextArea : goToDeal}
                      disabled={!hasNextArea && selectedDraftTasks.length === 0}
                      title={!hasNextArea && selectedDraftTasks.length === 0 ? "Select at least one task first" : undefined}
                    >
                      {hasNextArea ? "Next area" : "Deal the cards"}
                      <ArrowRight className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {step === 1 && (
          <div className="space-y-5">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
              <div>
                <h2 className="font-display text-2xl font-medium tracking-[-0.03em] text-deep">
                  Deal the cards.
                </h2>
                <p className="mt-1.5 max-w-xl text-[12px] leading-5 text-muted">
                  Draw one card at a time from the deck and deal it to a player.
                  Skip a card to send it to the bottom of the deck, or leave it
                  unassigned for later.
                </p>
              </div>
              {kids.length > 0 && (
                <button
                  type="button"
                  onClick={toggleIncludeKids}
                  aria-pressed={includeKids}
                  className={cn(
                    "inline-flex shrink-0 items-center gap-2 rounded-2xl border px-3.5 py-2 text-[11px] font-semibold transition-colors",
                    includeKids
                      ? "border-[#d3a35d] bg-[#f6f0e3] text-[#7c6744]"
                      : "border-line bg-wash text-muted hover:border-seaglass hover:text-deep",
                  )}
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  {includeKids ? "Kids included in deal" : "Include kids in deal"}
                </button>
              )}
            </div>

            {players.length === 0 ? (
              <div className="rounded-2xl bg-wash p-4">
                <p className="text-[12px] font-semibold text-deep">
                  There are no players yet. All {selectedDraftTasks.length} tasks
                  will be saved unassigned.
                </p>
              </div>
            ) : (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-line bg-wash/50 px-4 py-3">
                  <div className="flex items-center gap-2.5">
                    {currentPlayer && (
                      <Avatar member={currentPlayer} size="sm" />
                    )}
                    <div>
                      <p className="text-[10.5px] font-semibold uppercase tracking-[0.14em] text-muted">
                        Suggested turn
                      </p>
                      <p className="text-[12.5px] font-semibold text-deep">
                        {currentPlayer?.display_name}
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-paper px-3 py-1 text-[10.5px] font-semibold text-deep shadow-sm">
                      <Layers className="h-3.5 w-3.5 text-teal" />
                      {deck.length} of {selectedDraftTasks.length} in deck
                    </span>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      onClick={shuffleDeck}
                      disabled={deck.length < 2}
                    >
                      <Shuffle className="h-3.5 w-3.5" />
                      Shuffle
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      onClick={undoLastDeal}
                      disabled={dealHistory.length === 0}
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      Undo
                    </Button>
                  </div>
                </div>

                {topCard ? (
                  <div className="mx-auto max-w-md pt-1">
                    <div className="relative pb-2.5">
                      {deck.length > 2 && (
                        <div
                          aria-hidden="true"
                          className="absolute inset-x-4 bottom-0 top-3 rounded-[24px] border border-line bg-wash/80"
                        />
                      )}
                      {deck.length > 1 && (
                        <div
                          aria-hidden="true"
                          className="absolute inset-x-2 bottom-1 top-1.5 rounded-[24px] border border-line bg-paper shadow-sm"
                        />
                      )}
                      {(() => {
                        const room = roomById.get(topCard.roomKey);
                        const category = CATEGORY_META[topCard.category];
                        return (
                          <div className="relative rounded-[24px] border-2 border-seaglass bg-paper p-5 shadow-soft">
                            <div className="flex items-center justify-between gap-2">
                              <span className="inline-flex items-center gap-1.5 rounded-full bg-wash px-3 py-1 text-[10.5px] font-semibold uppercase tracking-[0.12em] text-deep">
                                <span aria-hidden="true">
                                  <AppEmoji
                                    emoji={room?.emoji ?? "🏠"}
                                    fallback={
                                      room
                                        ? room.name.trim().charAt(0).toUpperCase()
                                        : "H"
                                    }
                                  />
                                </span>
                                {room?.name ?? "Home"}
                              </span>
                              <span className="inline-flex items-center gap-1 rounded-full bg-[#f6f0e3] px-2.5 py-1 text-[10.5px] font-semibold text-[#7c6744]">
                                <Star className="h-3 w-3 fill-[#d3a35d] text-[#d3a35d]" />
                                {topCard.points} pts
                              </span>
                            </div>

                            <div className="my-5 text-center">
                              <input
                                value={topCard.title}
                                onChange={(event) =>
                                  updateTask(topCard.id, { title: event.target.value })
                                }
                                className="w-full rounded-md bg-transparent text-center font-display text-2xl font-medium tracking-[-0.02em] text-deep outline-none ring-0 placeholder:text-muted/50 focus:bg-wash/60"
                                aria-label="Task name"
                                placeholder="Task name"
                              />
                              <div className="mt-2.5 flex flex-wrap items-center justify-center gap-2 text-[10.5px] text-muted">
                                <span className="inline-flex items-center gap-1 rounded-full bg-wash px-2.5 py-0.5">
                                  <span>
                                    <AppEmoji emoji={category.emoji} />
                                  </span>
                                  {category.label}
                                </span>
                                <span className="inline-flex items-center gap-1 rounded-full bg-wash px-2.5 py-0.5">
                                  <Clock className="h-3 w-3" />
                                  {topCard.durationMinutes ?? 10} min
                                </span>
                                <span className="rounded-full bg-wash px-2.5 py-0.5">
                                  {frequencyLabel(topCard.interval, topCard.unit)}
                                </span>
                              </div>
                            </div>

                            <div className="space-y-2 border-t border-line pt-4">
                              <p className="text-center text-[10px] font-semibold uppercase tracking-[0.14em] text-muted">
                                Deal this card to
                              </p>
                              <div className="grid gap-2 sm:grid-cols-2">
                                {players.map((player) => {
                                  const isTurn =
                                    currentPlayer?.id === player.id;
                                  return (
                                    <button
                                      key={player.id}
                                      type="button"
                                      onClick={() =>
                                        dealCardTo(topCard.id, player.id)
                                      }
                                      className={cn(
                                        "flex items-center gap-2.5 rounded-2xl border px-3 py-2.5 text-left transition-all hover:-translate-y-0.5 hover:shadow-sm",
                                        isTurn
                                          ? "border-deep bg-deep text-white"
                                          : "border-line bg-wash/70 text-deep hover:border-seaglass hover:bg-paper",
                                      )}
                                    >
                                      <Avatar member={player} size="sm" />
                                      <div className="min-w-0 flex-1">
                                        <p className="truncate text-[12px] font-semibold">
                                          {player.display_name}
                                        </p>
                                        <p
                                          className={cn(
                                            "text-[10.5px]",
                                            isTurn
                                              ? "text-seaglass"
                                              : "text-muted",
                                          )}
                                        >
                                          {player.role === "child"
                                            ? "Kid · "
                                            : ""}
                                          {pickedCount(player.id)} card
                                          {pickedCount(player.id) === 1
                                            ? ""
                                            : "s"}
                                        </p>
                                      </div>
                                    </button>
                                  );
                                })}
                              </div>
                              <div className="flex items-center justify-between gap-2 pt-1">
                                <button
                                  type="button"
                                  onClick={() => skipToBottom(topCard.id)}
                                  disabled={deck.length <= 1}
                                  className="inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-[10.5px] font-medium text-muted transition-colors hover:bg-wash hover:text-deep disabled:opacity-40"
                                >
                                  <SkipForward className="h-3.5 w-3.5" />
                                  Put at bottom
                                </button>
                                <button
                                  type="button"
                                  onClick={() => leaveUnassigned(topCard.id)}
                                  className="inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-[10.5px] font-medium text-muted transition-colors hover:bg-wash hover:text-deep"
                                >
                                  Leave unassigned
                                </button>
                              </div>
                            </div>
                          </div>
                        );
                      })()}
                    </div>
                  </div>
                ) : (
                  <div className="rounded-[24px] border border-seaglass bg-[#e7f0ef]/60 p-5 text-center">
                    <CheckCircle2 className="mx-auto h-7 w-7 text-teal" />
                    <p className="mt-2 font-display text-xl font-medium text-deep">
                      All {selectedDraftTasks.length} cards dealt!
                    </p>
                    <p className="mt-1 text-[11.5px] text-muted">
                      Review each player’s hand below, return any card to the
                      deck, or save your house.
                    </p>
                  </div>
                )}
              </>
            )}

            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                size="sm"
                variant="secondary"
                onClick={autoDeal}
                disabled={players.length === 0 || deck.length === 0}
              >
                <Shuffle className="h-3.5 w-3.5" />
                Deal the rest evenly
              </Button>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={resetDeal}
                disabled={
                  Object.keys(assignments).length === 0 &&
                  setAsideIds.length === 0
                }
              >
                Reset the deal
              </Button>
              <span className="text-[10px] font-medium text-muted">
                Tasks can stay unassigned. Assign or move them any time.
              </span>
            </div>

            <div className="grid gap-2.5 sm:grid-cols-2">
              {players.map((player) => {
                const mine = selectedDraftTasks.filter((task) =>
                  (assignments[task.id] ?? []).includes(player.id),
                );
                const totalMinutes = mine.reduce(
                  (sum, task) => sum + (task.durationMinutes ?? 10),
                  0,
                );
                return (
                  <div
                    key={player.id}
                    className={cn(
                      "rounded-2xl border p-3.5",
                      currentPlayer?.id === player.id && topCard
                        ? "border-deep bg-wash/60"
                        : "border-line bg-paper",
                    )}
                  >
                    <div className="flex items-center gap-2">
                      <Avatar member={player} size="sm" />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[12px] font-semibold text-deep">
                          {player.display_name}
                          {player.role === "child" && (
                            <span className="ml-1.5 rounded-full bg-[#f6f0e3] px-1.5 py-0.5 text-[10.5px] font-semibold text-[#7c6744]">
                              Kid
                            </span>
                          )}
                        </p>
                        <p className="text-[10px] text-muted">
                          {mine.length} card{mine.length === 1 ? "" : "s"} ·{" "}
                          {mine.reduce((sum, task) => sum + task.points, 0)} pts
                          {mine.length > 0 && ` · ~${totalMinutes} min`}
                        </p>
                      </div>
                      {mine.length > 0 && (
                        <CheckCircle2 className="h-4 w-4 text-teal" />
                      )}
                    </div>
                    {mine.length > 0 ? (
                      <div className="mt-2.5 flex flex-wrap gap-1.5">
                        {mine.map((task) => {
                          const room = roomById.get(task.roomKey);
                          return (
                            <span
                              key={task.id}
                              className="inline-flex items-center gap-1 rounded-lg border border-line bg-paper px-2 py-1 text-[10.5px] text-deep shadow-sm"
                            >
                              <span aria-hidden="true">
                                <AppEmoji
                                  emoji={room?.emoji ?? "🏠"}
                                  fallback={
                                    room
                                      ? room.name.trim().charAt(0).toUpperCase()
                                      : "H"
                                  }
                                />
                              </span>
                              {task.title}
                              <button
                                type="button"
                                onClick={() => returnCard(task.id)}
                                className="text-muted hover:text-clay"
                                aria-label={`Return ${task.title} to deck`}
                              >
                                <X className="h-2.5 w-2.5" />
                              </button>
                            </span>
                          );
                        })}
                      </div>
                    ) : (
                      <p className="mt-2 rounded-lg bg-wash px-2 py-1.5 text-[10px] text-muted">
                        No cards yet.
                      </p>
                    )}
                  </div>
                );
              })}
            </div>

            {setAsideIds.length > 0 && (
              <div className="rounded-2xl border border-line bg-wash/50 p-3">
                <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-muted">
                  Left unassigned ({setAsideIds.length})
                </p>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {selectedDraftTasks
                    .filter((task) => setAsideSet.has(task.id))
                    .map((task) => (
                      <span
                        key={task.id}
                        className="inline-flex items-center gap-1 rounded-lg bg-paper px-2 py-1 text-[10.5px] text-muted shadow-sm"
                      >
                        {task.title}
                        <button
                          type="button"
                          onClick={() => returnCard(task.id)}
                          className="text-muted hover:text-deep"
                          aria-label={`Return ${task.title} to deck`}
                        >
                          <X className="h-2.5 w-2.5" />
                        </button>
                      </span>
                    ))}
                </div>
              </div>
            )}

            <div className="rounded-2xl bg-[#f6f0e3] px-4 py-3 text-[11px] text-[#7c6744]">
              <p className="flex items-center gap-1.5 font-semibold">
                <Sparkles className="h-3.5 w-3.5" />
                This is a starting point, not a life sentence.
              </p>
              <p className="mt-1 leading-5">
                The house will show which areas need the most attention. Tasks can move,
                be split, or be swapped later.
              </p>
            </div>

            <form
              action={formAction}
              onSubmit={() => {
                try {
                  localStorage.removeItem(storageKey);
                } catch {
                  // ignore
                }
              }}
              className="space-y-3"
            >
              <input type="hidden" name="payload" value={JSON.stringify(payload)} />
              {reviewMode && <input type="hidden" name="reviewMode" value="1" />}
              <div className="flex flex-col-reverse gap-2 border-t border-line pt-4 sm:flex-row sm:items-center sm:justify-between">
                <Button type="button" variant="ghost" onClick={backToAreas}>
                  <ArrowLeft className="h-4 w-4" />
                  Back to areas
                </Button>
                <div className="flex items-center gap-2 sm:justify-end">
                  <Button
                    type="submit"
                    disabled={pending || !canFinish || payload.rooms.length === 0}
                  >
                    {pending ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Check className="h-4 w-4" />
                    )}
                    {dealMode
                      ? "Save assignments"
                      : reviewMode
                        ? "Finish rhythm check"
                        : "Save our house"}
                  </Button>
                </div>
              </div>
              {!canFinish && (
                <p className="text-right text-[10px] text-clay">
                  {hasNameConflict
                    ? "Two areas can’t share a name. Rename one of them."
                    : "Keep at least one task to save."}
                </p>
              )}
            </form>
          </div>
        )}

        <div className="mt-4 flex flex-wrap items-center gap-2 text-[10px] text-muted">
          <Badge className="bg-mist text-muted">
            <Users className="h-3 w-3" />
            {adults.length} adult{adults.length === 1 ? "" : "s"}
          </Badge>
          <Badge className="bg-mist text-muted">
            <CheckCircle2 className="h-3 w-3" />
            {selectedDraftTasks.length} task
            {selectedDraftTasks.length === 1 ? "" : "s"}
          </Badge>
          <Badge className="bg-mist text-muted">
            <Clock className="h-3 w-3" />
            Priority is automatic
          </Badge>
          {household.setup_completed_at && (
            <Badge className="bg-[#e7f0ef] text-[#3f6668]">
              <Sparkles className="h-3 w-3" />
              Already set up once
            </Badge>
          )}
        </div>
      </div>
    </div>
  );
}
