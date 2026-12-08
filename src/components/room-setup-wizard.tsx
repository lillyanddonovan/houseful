"use client";

import { useActionState, useMemo, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Clock,
  Loader2,
  Plus,
  Shuffle,
  Sparkles,
  Star,
  Users,
  X,
} from "lucide-react";
import { saveRoomSetupAction } from "@/app/actions/rooms";
import { Avatar, Badge, Button, inputClass, selectClass } from "@/components/ui";
import { CATEGORY_META, CATEGORY_ORDER } from "@/lib/constants";
import { ROOM_EMOJIS, ROOM_SUGGESTIONS } from "@/lib/room-catalog";
import type {
  ActionState,
  FrequencyUnit,
  Household,
  HouseholdMember,
  Room,
  RoomSetupPayload,
  TaskCategory,
} from "@/lib/types";
import { cn, frequencyLabel } from "@/lib/utils";

type WizardRoom = {
  key: string;
  name: string;
  emoji: string;
  suggestionKey?: string;
  custom?: boolean;
};

type DraftTask = {
  id: string;
  roomKey: string;
  title: string;
  notes: string | null;
  category: TaskCategory;
  points: number;
  durationMinutes: number | null;
  interval: number | null;
  unit: FrequencyUnit | null;
  selected: boolean;
  custom?: boolean;
};

const PREFERRED_ROOMS = ["kitchen", "bathroom", "living-room", "laundry"];
const STEPS = ["Rooms", "The jobs", "Deal the cards"];

function suggestionRoom(suggestionKey: string): WizardRoom | null {
  const suggestion = ROOM_SUGGESTIONS.find((room) => room.key === suggestionKey);
  if (!suggestion) return null;
  return {
    key: suggestion.key,
    name: suggestion.name,
    emoji: suggestion.emoji,
    suggestionKey: suggestion.key,
  };
}

function tasksForRoom(room: WizardRoom): DraftTask[] {
  if (!room.suggestionKey) return [];
  const suggestion = ROOM_SUGGESTIONS.find((item) => item.key === room.suggestionKey);
  if (!suggestion) return [];
  return suggestion.tasks
    .filter((task) => task.stage === 1)
    .map((task) => ({
      id: `${room.key}::${task.title}`,
      roomKey: room.key,
      title: task.title,
      notes: task.notes ?? null,
      category: task.category,
      points: task.points,
      durationMinutes: task.durationMinutes,
      interval: task.interval,
      unit: task.unit,
      selected: true,
    }));
}

function StepDots({ step }: { step: number }) {
  return (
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

export function RoomSetupWizard({
  household,
  members,
  rooms,
}: {
  household: Household;
  members: HouseholdMember[];
  rooms: Room[];
}) {
  const existingNames = useMemo(
    () => new Set(rooms.map((room) => room.name.trim().toLowerCase())),
    [rooms],
  );
  const availableSuggestions = ROOM_SUGGESTIONS.filter(
    (room) => !existingNames.has(room.name.trim().toLowerCase()),
  );

  const [step, setStep] = useState(0);
  const [selectedRooms, setSelectedRooms] = useState<WizardRoom[]>(() => {
    if (rooms.length > 0) return [];
    return ROOM_SUGGESTIONS.filter((room) => PREFERRED_ROOMS.includes(room.key))
      .map((room) => suggestionRoom(room.key))
      .filter((room): room is WizardRoom => Boolean(room));
  });
  const [draftTasks, setDraftTasks] = useState<DraftTask[]>([]);
  const [customRoomName, setCustomRoomName] = useState("");
  const [customRoomEmoji, setCustomRoomEmoji] = useState("🏠");
  const [taskRoom, setTaskRoom] = useState("");
  const [taskTitle, setTaskTitle] = useState("");
  const [taskCategory, setTaskCategory] = useState<TaskCategory>("cleaning");
  const [taskPoints, setTaskPoints] = useState(10);
  const [taskDuration, setTaskDuration] = useState(15);
  const [taskInterval, setTaskInterval] = useState(1);
  const [taskUnit, setTaskUnit] = useState<FrequencyUnit>("week");
  const [assignments, setAssignments] = useState<Record<string, string[]>>({});
  const [turn, setTurn] = useState(0);
  const [wizardError, setWizardError] = useState<string | null>(null);
  const [state, formAction, pending] = useActionState<ActionState, FormData>(
    saveRoomSetupAction,
    null,
  );

  const adults = members.filter(
    (member) => member.role === "owner" || member.role === "admin" || member.role === "adult",
  );
  const selectedDraftTasks = draftTasks.filter(
    (task) => task.selected && task.title.trim().length > 0,
  );
  const currentAdult = adults.length ? adults[turn % adults.length] : null;

  const toggleRoom = (room: WizardRoom) => {
    setSelectedRooms((current) =>
      current.some((item) => item.key === room.key)
        ? current.filter((item) => item.key !== room.key)
        : [...current, room],
    );
  };

  const addCustomRoom = () => {
    const name = customRoomName.trim();
    if (!name) {
      setWizardError("Give the room a name first.");
      return;
    }
    if (
      selectedRooms.some(
        (room) => room.name.trim().toLowerCase() === name.toLowerCase(),
      ) ||
      existingNames.has(name.toLowerCase())
    ) {
      setWizardError("That room is already in the house.");
      return;
    }
    setSelectedRooms((current) => [
      ...current,
      {
        key: `custom-${Date.now()}`,
        name,
        emoji: customRoomEmoji,
        custom: true,
      },
    ]);
    setCustomRoomName("");
    setCustomRoomEmoji("🏠");
    setWizardError(null);
  };

  const syncDraftTasks = () => {
    setDraftTasks((current) => {
      const kept = current.filter((task) =>
        selectedRooms.some((room) => room.key === task.roomKey),
      );
      const next = [...kept];
      for (const room of selectedRooms) {
        for (const task of tasksForRoom(room)) {
          if (!next.some((existing) => existing.id === task.id)) {
            next.push(task);
          }
        }
      }
      return next;
    });
  };

  const goNext = () => {
    setWizardError(null);
    if (step === 0) {
      if (selectedRooms.length === 0) {
        setWizardError("Choose at least one room to get started.");
        return;
      }
      syncDraftTasks();
      setStep(1);
      return;
    }
    if (step === 1) {
      if (selectedDraftTasks.length === 0) {
        setWizardError("Keep at least one job on the table.");
        return;
      }
      if (adults.length <= 1) {
        const soleAdult = adults[0];
        setAssignments(
          Object.fromEntries(
            selectedDraftTasks.map((task) => [
              task.id,
              soleAdult ? [soleAdult.id] : [],
            ]),
          ),
        );
      } else {
        setAssignments({});
        setTurn(0);
      }
      setStep(2);
    }
  };

  const goBack = () => {
    setWizardError(null);
    setStep((current) => Math.max(0, current - 1));
  };

  const updateTask = (id: string, patch: Partial<DraftTask>) => {
    setDraftTasks((current) =>
      current.map((task) => (task.id === id ? { ...task, ...patch } : task)),
    );
  };

  const addCustomTask = () => {
    const title = taskTitle.trim();
    if (!title || !taskRoom) {
      setWizardError("Pick a room and name the job.");
      return;
    }
    setDraftTasks((current) => [
      ...current,
      {
        id: `custom-${Date.now()}-${current.length}`,
        roomKey: taskRoom,
        title,
        notes: null,
        category: taskCategory,
        points: taskPoints,
        durationMinutes: taskDuration,
        interval: taskInterval,
        unit: taskUnit,
        selected: true,
        custom: true,
      },
    ]);
    setTaskTitle("");
    setWizardError(null);
  };

  const pickedCount = (memberId: string) =>
    selectedDraftTasks.filter((task) =>
      (assignments[task.id] ?? []).includes(memberId),
    ).length;

  const deck = selectedDraftTasks.filter(
    (task) => (assignments[task.id] ?? []).length === 0,
  );

  const pick = (taskId: string) => {
    if (!currentAdult) return;
    setAssignments((current) => ({
      ...current,
      [taskId]: [currentAdult.id],
    }));
    setTurn((current) => current + 1);
    setWizardError(null);
  };

  const pass = () => {
    if (!currentAdult) return;
    if (deck.length > 0 && pickedCount(currentAdult.id) === 0) {
      setWizardError(
        `${currentAdult.display_name} needs at least one card before passing.`,
      );
      return;
    }
    setTurn((current) => current + 1);
    setWizardError(null);
  };

  const returnCard = (taskId: string) => {
    setAssignments((current) => {
      const next = { ...current };
      delete next[taskId];
      return next;
    });
  };

  const autoDeal = () => {
    if (adults.length === 0) return;
    setAssignments((current) => {
      const next = { ...current };
      let index = turn;
      for (const task of selectedDraftTasks) {
        if ((next[task.id] ?? []).length === 0) {
          const adult = adults[index % adults.length];
          next[task.id] = [adult.id];
          index += 1;
        }
      }
      return next;
    });
  };

  const minimumMet =
    adults.length === 0 ||
    adults.every((adult) => pickedCount(adult.id) >= 1);
  const canFinish = minimumMet;

  const payload: RoomSetupPayload = {
    rooms: selectedRooms
      .map((room) => ({
        name: room.name,
        emoji: room.emoji,
        tasks: selectedDraftTasks
          .filter((task) => task.roomKey === room.key)
          .map((task) => ({
            title: task.title,
            notes: task.notes,
            category: task.category,
            points: task.points,
            durationMinutes: task.durationMinutes,
            frequencyInterval: task.interval,
            frequencyUnit: task.unit,
            stage: 1 as const,
            assigneeIds: assignments[task.id] ?? [],
          })),
      }))
      .filter((room) => room.tasks.length > 0),
  };

  const roomById = new Map(selectedRooms.map((room) => [room.key, room]));

  return (
    <div className="rounded-[26px] border border-line bg-paper shadow-soft">
      <div className="flex flex-col gap-4 border-b border-line px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-teal">
            Room setup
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
          <div className="space-y-6">
            <div>
              <h2 className="font-display text-2xl font-medium tracking-[-0.03em] text-deep">
                Which rooms make up your home?
              </h2>
              <p className="mt-1.5 max-w-xl text-[12px] leading-5 text-muted">
                Pick the spaces you actually look after. The app will suggest
                the jobs that usually live there, with a sensible rhythm you can
                change.
              </p>
            </div>

            {rooms.length > 0 && (
              <div className="rounded-2xl bg-wash p-3.5 text-[11px] text-muted">
                Already set up:{" "}
                <span className="font-medium text-deep">
                  {rooms.map((room) => `${room.emoji} ${room.name}`).join(" · ")}
                </span>
                . You can add more rooms here, or manage their jobs in{" "}
                <span className="font-medium text-deep">Rooms</span>.
              </div>
            )}

            <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
              {availableSuggestions.map((suggestion) => {
                const wizardRoom = suggestionRoom(suggestion.key);
                if (!wizardRoom) return null;
                const active = selectedRooms.some(
                  (room) => room.key === wizardRoom.key,
                );
                return (
                  <button
                    key={suggestion.key}
                    type="button"
                    onClick={() => toggleRoom(wizardRoom)}
                    className={cn(
                      "flex items-start gap-3 rounded-2xl border p-3 text-left transition-all",
                      active
                        ? "border-deep bg-deep text-white shadow-soft"
                        : "border-line bg-paper text-deep hover:border-seaglass hover:bg-wash",
                    )}
                  >
                    <span
                      className={cn(
                        "flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-xl",
                        active ? "bg-white/10" : "bg-mist",
                      )}
                    >
                      {suggestion.emoji}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center justify-between gap-2">
                        <span className="text-[13px] font-semibold">
                          {suggestion.name}
                        </span>
                        <span
                          className={cn(
                            "flex h-4 w-4 items-center justify-center rounded-full border",
                            active
                              ? "border-white/60 bg-white text-deep"
                              : "border-line text-transparent",
                          )}
                        >
                          <Check className="h-2.5 w-2.5" strokeWidth={3} />
                        </span>
                      </span>
                      <span
                        className={cn(
                          "mt-0.5 block text-[10.5px] leading-4",
                          active ? "text-white/65" : "text-muted",
                        )}
                      >
                        {suggestion.blurb}
                      </span>
                      <span
                        className={cn(
                          "mt-1.5 block text-[9.5px] font-medium uppercase tracking-[0.1em]",
                          active ? "text-seaglass" : "text-teal",
                        )}
                      >
                        {suggestion.tasks.filter((task) => task.stage === 1).length}{" "}
                        starter jobs
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="rounded-2xl border border-dashed border-seaglass bg-wash/50 p-4">
              <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted">
                Add your own room
              </p>
              <div className="mt-2 flex flex-col gap-2 sm:flex-row">
                <div className="flex min-w-0 flex-1 flex-wrap gap-1">
                  {ROOM_EMOJIS.slice(0, 10).map((emoji) => (
                    <button
                      key={emoji}
                      type="button"
                      onClick={() => setCustomRoomEmoji(emoji)}
                      className={cn(
                        "flex h-8 w-8 items-center justify-center rounded-lg border text-base transition-colors",
                        customRoomEmoji === emoji
                          ? "border-deep bg-deep"
                          : "border-line bg-paper hover:border-seaglass",
                      )}
                      aria-label={`Use ${emoji}`}
                    >
                      {emoji}
                    </button>
                  ))}
                </div>
                <div className="flex gap-2">
                  <input
                    value={customRoomName}
                    onChange={(event) => setCustomRoomName(event.target.value)}
                    placeholder="e.g. Spare room"
                    className={cn(inputClass, "h-9 flex-1 sm:w-44")}
                  />
                  <Button type="button" size="sm" variant="secondary" onClick={addCustomRoom}>
                    <Plus className="h-3.5 w-3.5" />
                    Add
                  </Button>
                </div>
              </div>
            </div>

            {selectedRooms.some((room) => room.custom) && (
              <div className="flex flex-wrap gap-2">
                {selectedRooms
                  .filter((room) => room.custom)
                  .map((room) => (
                    <Badge key={room.key} className="bg-mist text-deep">
                      {room.emoji} {room.name}
                      <button
                        type="button"
                        onClick={() => toggleRoom(room)}
                        className="ml-1 text-muted hover:text-deep"
                        aria-label={`Remove ${room.name}`}
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </Badge>
                  ))}
              </div>
            )}
          </div>
        )}

        {step === 1 && (
          <div className="space-y-5">
            <div>
              <h2 className="font-display text-2xl font-medium tracking-[-0.03em] text-deep">
                Here is the starter set.
              </h2>
              <p className="mt-1.5 max-w-xl text-[12px] leading-5 text-muted">
                Tap a job off if it does not belong. Everything else is a
                suggestion: change the points, the minutes, or how often it
                comes around. More jobs for each room can be layered in later.
              </p>
            </div>

            <div className="space-y-4">
              {selectedRooms.map((room) => {
                const tasks = draftTasks.filter((task) => task.roomKey === room.key);
                if (tasks.length === 0) return null;
                return (
                  <section key={room.key} className="rounded-2xl border border-line">
                    <div className="flex items-center justify-between gap-2 border-b border-line bg-wash/60 px-3.5 py-2.5">
                      <p className="flex items-center gap-2 text-[12px] font-semibold text-deep">
                        <span className="text-base">{room.emoji}</span>
                        {room.name}
                      </p>
                      <span className="text-[10px] text-muted">
                        {tasks.filter((task) => task.selected).length} selected
                      </span>
                    </div>
                    <div className="divide-y divide-line/70">
                      {tasks.map((task) => (
                        <div
                          key={task.id}
                          className={cn(
                            "px-3.5 py-3 transition-opacity",
                            !task.selected && "opacity-45",
                          )}
                        >
                          <div className="flex items-start gap-2.5">
                            <button
                              type="button"
                              onClick={() =>
                                updateTask(task.id, { selected: !task.selected })
                              }
                              className={cn(
                                "mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md border transition-colors",
                                task.selected
                                  ? "border-deep bg-deep text-white"
                                  : "border-line text-transparent hover:border-seaglass",
                              )}
                              aria-label={
                                task.selected
                                  ? `Remove ${task.title}`
                                  : `Add ${task.title}`
                              }
                            >
                              <Check className="h-3 w-3" strokeWidth={3} />
                            </button>
                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <p className="text-[12.5px] font-semibold text-deep">
                                  {task.title}
                                </p>
                                <Badge className="bg-mist text-[9px] text-muted">
                                  {CATEGORY_META[task.category].emoji}{" "}
                                  {CATEGORY_META[task.category].label}
                                </Badge>
                                {task.custom && (
                                  <Badge className="bg-[#f4f1e8] text-[9px] text-[#7c6744]">
                                    yours
                                  </Badge>
                                )}
                                {task.custom && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setDraftTasks((current) =>
                                        current.filter((item) => item.id !== task.id),
                                      )
                                    }
                                    className="text-[10px] font-semibold text-clay hover:underline"
                                  >
                                    Remove
                                  </button>
                                )}
                              </div>
                              <div className="mt-2 flex flex-wrap items-center gap-2 text-[10px] text-muted">
                                <label className="inline-flex items-center gap-1 rounded-lg bg-wash px-2 py-1">
                                  <Star className="h-3 w-3 fill-[#d3a35d] text-[#d3a35d]" />
                                  <input
                                    type="number"
                                    min={1}
                                    max={1000}
                                    value={task.points}
                                    onChange={(event) =>
                                      updateTask(task.id, {
                                        points: Math.max(1, Number(event.target.value) || 1),
                                      })
                                    }
                                    className="w-10 bg-transparent text-center font-semibold text-deep focus:outline-none"
                                    aria-label={`Points for ${task.title}`}
                                  />
                                  pts
                                </label>
                                <span className="inline-flex items-center gap-1 rounded-lg bg-wash px-2 py-1">
                                  <Clock className="h-3 w-3" />
                                  <input
                                    type="number"
                                    min={1}
                                    max={1440}
                                    value={task.durationMinutes ?? 10}
                                    onChange={(event) =>
                                      updateTask(task.id, {
                                        durationMinutes: Math.max(
                                          1,
                                          Number(event.target.value) || 1,
                                        ),
                                      })
                                    }
                                    className="w-10 bg-transparent text-center font-semibold text-deep focus:outline-none"
                                    aria-label={`Minutes for ${task.title}`}
                                  />
                                  min
                                </span>
                                <FrequencyEditor
                                  interval={task.interval}
                                  unit={task.unit}
                                  onChange={(interval, unit) =>
                                    updateTask(task.id, { interval, unit })
                                  }
                                />
                              </div>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </section>
                );
              })}
            </div>

            <div className="rounded-2xl border border-dashed border-seaglass bg-wash/50 p-4">
              <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted">
                Add a job of your own
              </p>
              <div className="mt-2 grid gap-2 sm:grid-cols-[1.4fr_1fr_auto]">
                <input
                  value={taskTitle}
                  onChange={(event) => setTaskTitle(event.target.value)}
                  placeholder="What needs doing?"
                  className={cn(inputClass, "h-9")}
                />
                <select
                  value={taskRoom}
                  onChange={(event) => setTaskRoom(event.target.value)}
                  className={cn(selectClass, "h-9 py-0")}
                  aria-label="Room"
                >
                  <option value="">Choose a room</option>
                  {selectedRooms.map((room) => (
                    <option key={room.key} value={room.key}>
                      {room.emoji} {room.name}
                    </option>
                  ))}
                </select>
                <Button type="button" size="sm" variant="secondary" onClick={addCustomTask}>
                  <Plus className="h-3.5 w-3.5" />
                  Add job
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
                      {CATEGORY_META[category].emoji} {CATEGORY_META[category].label}
                    </option>
                  ))}
                </select>
                <label className="flex h-9 items-center gap-1 rounded-xl border border-line bg-paper px-2 text-[11px] text-muted">
                  <Star className="h-3 w-3 fill-[#d3a35d] text-[#d3a35d]" />
                  <input
                    type="number"
                    min={1}
                    max={1000}
                    value={taskPoints}
                    onChange={(event) => setTaskPoints(Number(event.target.value) || 1)}
                    className="w-12 bg-transparent text-center font-semibold text-deep focus:outline-none"
                    aria-label="New task points"
                  />
                  points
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
          </div>
        )}

        {step === 2 && (
          <div className="space-y-5">
            <div>
              <h2 className="font-display text-2xl font-medium tracking-[-0.03em] text-deep">
                Deal the cards.
              </h2>
              <p className="mt-1.5 max-w-xl text-[12px] leading-5 text-muted">
                Adults take turns picking one job at a time. One person can take
                several, but everyone needs at least one before the deal is
                done. Leftover cards stay unassigned.
              </p>
            </div>

            {adults.length <= 1 ? (
              <div className="rounded-2xl bg-wash p-4">
                <p className="text-[12px] font-semibold text-deep">
                  {adults[0]
                    ? `${adults[0].display_name} is the only adult here, so all ${selectedDraftTasks.length} jobs are theirs to start with.`
                    : "There are no adult profiles yet. The jobs will be saved unassigned."}
                </p>
                <p className="mt-1 text-[11px] text-muted">
                  You can share them later from the whole-house view.
                </p>
              </div>
            ) : (
              <div className="rounded-2xl border border-line bg-wash/50 p-4">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex items-center gap-2.5">
                    <Avatar member={currentAdult ?? adults[0]} size="md" />
                    <div>
                      <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-muted">
                        Picking now
                      </p>
                      <p className="text-[13px] font-semibold text-deep">
                        {currentAdult?.display_name}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="rounded-full bg-paper px-2.5 py-1 text-[10px] font-semibold text-muted">
                      {deck.length} card{deck.length === 1 ? "" : "s"} left
                    </span>
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      onClick={pass}
                      disabled={deck.length === 0}
                    >
                      Pass
                    </Button>
                  </div>
                </div>
              </div>
            )}

            {deck.length > 0 && (
              <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {deck.map((task) => {
                  const room = roomById.get(task.roomKey);
                  return (
                    <button
                      key={task.id}
                      type="button"
                      disabled={!currentAdult || adults.length <= 1}
                      onClick={() => pick(task.id)}
                      className="group flex flex-col rounded-2xl border border-line bg-paper p-3 text-left transition-all hover:-translate-y-0.5 hover:border-seaglass hover:shadow-soft disabled:cursor-default disabled:hover:translate-y-0 disabled:hover:border-line disabled:hover:shadow-none"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[10px] font-semibold uppercase tracking-[0.1em] text-muted">
                          {room ? `${room.emoji} ${room.name}` : "Home"}
                        </span>
                        <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-[#7c6744]">
                          <Star className="h-3 w-3 fill-[#d3a35d] text-[#d3a35d]" />
                          {task.points}
                        </span>
                      </div>
                      <p className="mt-1.5 line-clamp-2 text-[12.5px] font-semibold text-deep">
                        {task.title}
                      </p>
                      <div className="mt-auto flex items-center gap-2 pt-2 text-[9.5px] text-muted">
                        <span className="inline-flex items-center gap-1">
                          <Clock className="h-3 w-3" />
                          {task.durationMinutes ?? 10} min
                        </span>
                        <span className="h-0.5 w-0.5 rounded-full bg-seaglass" />
                        <span>{frequencyLabel(task.interval, task.unit)}</span>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                size="sm"
                variant="secondary"
                onClick={autoDeal}
                disabled={adults.length === 0 || deck.length === 0}
              >
                <Shuffle className="h-3.5 w-3.5" />
                Deal the rest evenly
              </Button>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={() => setAssignments({})}
                disabled={Object.keys(assignments).length === 0}
              >
                Reset the deal
              </Button>
              <span
                className={cn(
                  "text-[10px] font-medium",
                  minimumMet ? "text-[#3f6668]" : "text-clay",
                )}
              >
                {minimumMet
                  ? "Everyone has at least one card."
                  : "Each adult needs at least one card."}
              </span>
            </div>

            <div className="grid gap-2 sm:grid-cols-2">
              {adults.map((adult) => {
                const mine = selectedDraftTasks.filter((task) =>
                  (assignments[task.id] ?? []).includes(adult.id),
                );
                return (
                  <div
                    key={adult.id}
                    className={cn(
                      "rounded-2xl border p-3",
                      currentAdult?.id === adult.id
                        ? "border-deep bg-wash/60"
                        : "border-line bg-paper",
                    )}
                  >
                    <div className="flex items-center gap-2">
                      <Avatar member={adult} size="sm" />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[12px] font-semibold text-deep">
                          {adult.display_name}
                        </p>
                        <p className="text-[10px] text-muted">
                          {mine.length} card{mine.length === 1 ? "" : "s"} ·{" "}
                          {mine.reduce((sum, task) => sum + task.points, 0)} pts
                        </p>
                      </div>
                      {mine.length > 0 && (
                        <CheckCircle2 className="h-4 w-4 text-teal" />
                      )}
                    </div>
                    {mine.length > 0 ? (
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {mine.map((task) => (
                          <span
                            key={task.id}
                            className="inline-flex items-center gap-1 rounded-lg bg-paper px-2 py-1 text-[9.5px] text-deep shadow-sm"
                          >
                            {task.title}
                            <button
                              type="button"
                              onClick={() => returnCard(task.id)}
                              className="text-muted hover:text-clay"
                              aria-label={`Return ${task.title}`}
                            >
                              <X className="h-2.5 w-2.5" />
                            </button>
                          </span>
                        ))}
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

            <div className="rounded-2xl bg-[#f6f0e3] px-4 py-3 text-[11px] text-[#7c6744]">
              <p className="flex items-center gap-1.5 font-semibold">
                <Sparkles className="h-3.5 w-3.5" />
                This is a starting point, not a life sentence.
              </p>
              <p className="mt-1 leading-5">
                The house will show how hot each room is getting. Jobs can move,
                be split, or be swapped later.
              </p>
            </div>

            <form action={formAction} className="space-y-3">
              <input type="hidden" name="payload" value={JSON.stringify(payload)} />
              <div className="flex flex-col-reverse gap-2 border-t border-line pt-4 sm:flex-row sm:items-center sm:justify-between">
                <Button type="button" variant="ghost" onClick={goBack}>
                  <ArrowLeft className="h-4 w-4" />
                  Back to the jobs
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
                    Save our house
                  </Button>
                </div>
              </div>
              {!canFinish && (
                <p className="text-right text-[10px] text-clay">
                  {adults.length > 1
                    ? "Let every adult pick at least one card, or deal the rest evenly."
                    : "Keep at least one job to save."}
                </p>
              )}
            </form>
          </div>
        )}

        {step < 2 && (
          <div className="mt-6 flex flex-col-reverse gap-2 border-t border-line pt-4 sm:flex-row sm:items-center sm:justify-between">
            <Button
              type="button"
              variant="ghost"
              onClick={goBack}
              disabled={step === 0}
            >
              <ArrowLeft className="h-4 w-4" />
              Back
            </Button>
            <Button type="button" onClick={goNext}>
              {step === 0 ? "Choose the jobs" : "Deal the cards"}
              <ArrowRight className="h-4 w-4" />
            </Button>
          </div>
        )}

        <div className="mt-4 flex flex-wrap items-center gap-2 text-[10px] text-muted">
          <Badge className="bg-mist text-muted">
            <Users className="h-3 w-3" />
            {adults.length} adult{adults.length === 1 ? "" : "s"}
          </Badge>
          <Badge className="bg-mist text-muted">
            <CheckCircle2 className="h-3 w-3" />
            {selectedDraftTasks.length} starter job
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
