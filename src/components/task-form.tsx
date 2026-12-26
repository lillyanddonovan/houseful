"use client";

import { useEffect, useState, useTransition } from "react";
import { useActionState } from "react";
import {
  CalendarDays,
  Check,
  ChevronDown,
  Clock,
  Leaf,
  Loader2,
  MapPin,
  Plus,
  Repeat,
  RotateCcw,
  Sparkles,
  Star,
  Trash2,
  Users,
} from "lucide-react";
import {
  createTaskAction,
  deleteTaskAction,
  reopenTaskAction,
  updateTaskAction,
} from "@/app/actions/tasks";
import {
  CATEGORY_META,
  CATEGORY_ORDER,
  DURATION_OPTIONS,
  FREQUENCY_PRESETS,
  POINT_OPTIONS,
} from "@/lib/constants";
import type {
  ActionState,
  FrequencyUnit,
  HouseholdMember,
  Room,
  Task,
  TaskCategory,
} from "@/lib/types";
import {
  addDays,
  cn,
  composeTaskNotes,
  dependencyIds,
  fixedDayCommitmentLabel,
  fixedDayStatusLabel,
  formatDate,
  frequencyLabel,
  MONTH_LABELS,
  nextMonthdayDate,
  nextScheduledDate,
  seasonMonths,
  seasonalLabel,
  shareToFeed as taskSharesToFeed,
  snoozedUntil,
  taskDependencyTasks,
  toDateKey,
  WEEKDAY_OPTIONS,
} from "@/lib/utils";
import { AppEmoji } from "@/components/app-emoji";
import { DatePicker } from "@/components/date-picker";
import { suggestTaskTemplate } from "@/lib/room-catalog";
import {
  Avatar,
  Button,
  Field,
  inputClass,
  selectClass,
} from "@/components/ui";

function ActionMessage({ state }: { state: ActionState }) {
  if (!state?.error && !state?.success) return null;
  return (
    <div
      role="status"
      className={cn(
        "rounded-xl px-3.5 py-2.5 text-[12px] leading-5",
        state.error
          ? "bg-[#f7eae5] text-[#98543f]"
          : "bg-[#e7f0ef] text-[#3f6668]",
      )}
    >
      {state.error ?? state.success}
    </div>
  );
}

export function TaskForm({
  task,
  members,
  rooms,
  currentMember,
  onDone,
  canEdit = true,
  defaultRoomId,
  dependencyOptions = [],
  returnTo,
}: {
  task?: Task;
  members: HouseholdMember[];
  rooms: Room[];
  currentMember: HouseholdMember;
  onDone: (message?: string) => void;
  canEdit?: boolean;
  defaultRoomId?: string;
  /** All household tasks available to pick as prerequisites. */
  dependencyOptions?: Task[];
  /** Where to go after saving; lets the server action redirect without JS. */
  returnTo?: string;
}) {
  const isEditing = Boolean(task);
  const action = isEditing ? updateTaskAction : createTaskAction;
  const [state, formAction, pending] = useActionState(action, null);
  const [actionPending, startAction] = useTransition();
  const [actionMessage, setActionMessage] = useState<string | null>(null);

  const [title, setTitle] = useState(task?.title ?? "");
  const [season, setSeason] = useState<number[]>(() =>
    seasonMonths(task?.notes),
  );
  const [snoozeUntil] = useState<string | null>(() =>
    snoozedUntil(task?.notes),
  );
  const [category, setCategory] = useState<TaskCategory>(
    task?.category ?? "cleaning",
  );
  const [roomId, setRoomId] = useState(task?.room_id ?? defaultRoomId ?? "");
  const [points, setPoints] = useState(task?.points ?? 10);
  const [duration, setDuration] = useState<number | "">(
    task?.duration_minutes ?? "",
  );
  const [freqInterval, setFreqInterval] = useState<number | null>(
    task?.frequency_interval ?? null,
  );
  const [freqUnit, setFreqUnit] = useState<FrequencyUnit | null>(
    task?.frequency_unit ?? null,
  );
  const [freqWeekday, setFreqWeekday] = useState<number | null>(
    task?.frequency_weekday ?? null,
  );
  const [freqMonthday, setFreqMonthday] = useState<number | "">(
    task?.frequency_monthday ?? "",
  );
  const [mode, setMode] = useState<"once" | "repeat" | "seasonal">(
    seasonMonths(task?.notes).length > 0
      ? "seasonal"
      : task?.frequency_interval
        ? "repeat"
        : "once",
  );
  const [dueDate, setDueDate] = useState(task?.due_date ?? "");
  const [selectedMembers, setSelectedMembers] = useState<string[]>(
    task ? task.assignees.map((member) => member.id) : [currentMember.id],
  );
  const [dependencies, setDependencies] = useState<string[]>(() =>
    task ? dependencyIds(task.notes) : [],
  );
  const [repeatOpen, setRepeatOpen] = useState(() =>
    Boolean(
      task &&
        (seasonMonths(task.notes).length > 0 ||
          task.frequency_interval !== null ||
          task.frequency_weekday != null ||
          task.frequency_monthday != null),
    ),
  );
  const [dependenciesOpen, setDependenciesOpen] = useState(() =>
    Boolean(task && dependencyIds(task.notes).length > 0),
  );

  useEffect(() => {
    if (state?.success) onDone(state.success);
  }, [state, onDone]);

  const toggleMember = (id: string) => {
    setSelectedMembers((current) =>
      current.includes(id)
        ? current.filter((memberId) => memberId !== id)
        : [...current, id],
    );
  };

  const toggleDependency = (id: string) => {
    setDependencies((current) =>
      current.includes(id)
        ? current.filter((taskId) => taskId !== id)
        : [...current, id],
    );
  };

  const setQuickDate = (date: string) => {
    setDueDate(date);
  };

  const setFrequency = (interval: number | null, unit: FrequencyUnit | null) => {
    setFreqInterval(interval);
    setFreqUnit(unit);
    if (unit !== "week") setFreqWeekday(null);
    if (unit !== "month" && unit !== "year") setFreqMonthday("");
  };

  const chooseWeekday = (weekday: number) => {
    setFreqWeekday(weekday);
    setFreqMonthday("");
    if (freqUnit !== "week") {
      setFreqInterval(freqInterval ?? 1);
      setFreqUnit("week");
    }
    setDueDate(nextScheduledDate(new Date(), weekday, null, true) ?? "");
  };

  const toggleFixedDay = (enabled: boolean) => {
    if (!enabled) {
      setFreqWeekday(null);
      return;
    }
    chooseWeekday(freqWeekday ?? new Date().getDay());
  };

  const chooseMonthday = (value: number | "") => {
    setFreqMonthday(value);
    if (value === "") return;
    setFreqWeekday(null);
    if (freqUnit !== "month" && freqUnit !== "year") {
      setFreqInterval(1);
      setFreqUnit("month");
    }
    setDueDate(nextMonthdayDate(new Date(), value, true));
  };

  const clearSetDay = () => {
    setFreqWeekday(null);
    setFreqMonthday("");
  };

  const chooseMode = (next: "once" | "repeat" | "seasonal") => {
    setMode(next);
    if (next === "once") {
      setFrequency(null, null);
      clearSetDay();
    }
    if (next === "repeat" && (!freqInterval || !freqUnit)) {
      setFrequency(1, "week");
    }
    if (next === "seasonal") {
      setFrequency(1, "year");
      clearSetDay();
      if (season.length === 0) setSeason([new Date().getMonth() + 1]);
    }
  };

  const toggleMonth = (month: number) => {
    setSeason((current) =>
      current.includes(month)
        ? current.filter((value) => value !== month)
        : [...current, month],
    );
  };

  const template = isEditing ? null : suggestTaskTemplate(title);
  const applyTemplate = () => {
    if (!template) return;
    setTitle(template.title);
    setCategory(template.category);
    setPoints(template.points);
    setDuration(template.durationMinutes);
    setFrequency(template.interval, template.unit);
    clearSetDay();
    setMode("repeat");
    setRepeatOpen(true);
  };

  const today = toDateKey(new Date());
  const isSeasonal = mode === "seasonal";
  const repeatSummary = isSeasonal
    ? `Seasonal · ${seasonalLabel(season)}`
    : mode === "repeat"
      ? frequencyLabel(
          freqInterval,
          freqUnit,
          freqWeekday,
          freqMonthday === "" ? null : freqMonthday,
        )
      : "One-off task · does not repeat";
  const finalNotes = composeTaskNotes(task?.notes ?? null, {
    seasonMonths: isSeasonal ? season : [],
    snoozedUntil: snoozeUntil,
    shareToFeed: taskSharesToFeed(task?.notes),
    dependsOn: dependencies,
  });

  const dependencyCandidates = (() => {
    const options = dependencyOptions ?? [];
    const excluded = new Set<string>();
    if (task?.id) {
      excluded.add(task.id);
      // Exclude jobs that (directly or indirectly) already wait for this one.
      let changed = true;
      while (changed) {
        changed = false;
        for (const option of options) {
          if (excluded.has(option.id)) continue;
          const ids = dependencyIds(option.notes);
          if (ids.some((id) => excluded.has(id))) {
            excluded.add(option.id);
            changed = true;
          }
        }
      }
    }
    return options
      .filter((option) => !excluded.has(option.id))
      .sort((a, b) => {
        // Tasks in the area currently chosen for this job come first.
        const aSameArea = roomId ? a.room_id === roomId : !a.room_id;
        const bSameArea = roomId ? b.room_id === roomId : !b.room_id;
        if (aSameArea !== bSameArea) return aSameArea ? -1 : 1;
        if (a.status === "done" && b.status !== "done") return 1;
        if (b.status === "done" && a.status !== "done") return -1;
        return a.title.localeCompare(b.title);
      });
  })();

  if (!canEdit && task) {
    return (
      <div className="space-y-5">
        <div className="rounded-2xl bg-wash px-4 py-3">
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted">
            Category
          </p>
          <p className="mt-0.5 text-sm font-medium text-deep">
            <AppEmoji emoji={CATEGORY_META[task.category].emoji} />{" "}
            {CATEGORY_META[task.category].label}
          </p>
        </div>
        <div className="grid gap-4 text-sm sm:grid-cols-2">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted">
              Area
            </p>
            <p className="mt-1 text-deep">
              {task.room ? (
                <>
                  <AppEmoji
                    emoji={task.room.emoji}
                    fallback={task.room.name.trim().charAt(0).toUpperCase()}
                  />{" "}
                  {task.room.name}
                </>
              ) : (
                "No area"
              )}
            </p>
          </div>
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted">
              Due
            </p>
            <p className="mt-1 text-deep">
              {task.due_date
                ? formatDate(task.due_date, { dateStyle: "long" })
                : "No date"}
            </p>
          </div>
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted">
              Points
            </p>
            <p className="mt-1 flex items-center gap-1.5 text-deep">
              <Star className="h-4 w-4 fill-[#d3a35d] text-[#d3a35d]" />
              {task.points} points
            </p>
          </div>
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted">
              Rhythm
            </p>
            <p className="mt-1 text-deep">
              {seasonMonths(task.notes).length > 0
                ? `Seasonal · ${seasonalLabel(seasonMonths(task.notes))}`
                : frequencyLabel(
                    task.frequency_interval,
                    task.frequency_unit,
                    task.frequency_weekday,
                    task.frequency_monthday,
                  )}
            </p>
            {fixedDayCommitmentLabel(task) && (
              <p className="mt-1 text-[10.5px] font-semibold text-teal">
                {fixedDayStatusLabel(task) ?? fixedDayCommitmentLabel(task)}
              </p>
            )}
          </div>
        </div>
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted">
            Assigned to
          </p>
          <div className="mt-2 flex flex-wrap gap-2">
            {task.assignees.length ? (
              task.assignees.map((member) => (
                <span
                  key={member.id}
                  className="inline-flex items-center gap-1.5 rounded-full bg-mist px-2.5 py-1 text-xs text-deep"
                >
                  <Avatar member={member} size="xs" />
                  {member.display_name}
                </span>
              ))
            ) : (
              <span className="text-sm text-muted">Anyone in the house</span>
            )}
          </div>
        </div>
        {taskDependencyTasks(task, dependencyOptions).length > 0 && (
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted">
              Needs to happen after
            </p>
            <div className="mt-2 flex flex-wrap gap-2">
              {taskDependencyTasks(task, dependencyOptions).map((dependency) => (
                <span
                  key={dependency.id}
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs",
                    dependency.status === "done"
                      ? "bg-mist text-muted"
                      : "bg-[#f7eae5] text-clay",
                  )}
                >
                  {dependency.title}
                  <span className="text-[10px] font-semibold">
                    {dependency.status === "done" ? "Done" : "Waiting"}
                  </span>
                </span>
              ))}
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    <form action={formAction} className="space-y-5">
      {task && <input type="hidden" name="taskId" value={task.id} />}
      {returnTo && <input type="hidden" name="returnTo" value={returnTo} />}
      <input type="hidden" name="category" value={category} />
      <input type="hidden" name="priority" value="medium" />
      <input type="hidden" name="status" value="todo" />
      <input
        type="hidden"
        name="frequency_interval"
        value={freqInterval ?? ""}
      />
      <input type="hidden" name="frequency_unit" value={freqUnit ?? ""} />
      <input
        type="hidden"
        name="frequency_weekday"
        value={freqWeekday ?? ""}
      />
      <input
        type="hidden"
        name="frequency_monthday"
        value={freqMonthday}
      />

      <div className="space-y-3">
        <Field label="What needs doing?" htmlFor="task-title">
          <input
            id="task-title"
            name="title"
            required
            maxLength={160}
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            placeholder="e.g. Wipe down the kitchen benches"
            className={inputClass}
            autoFocus
          />
          {template && (
            <button
              type="button"
              onClick={applyTemplate}
              className="mt-2 flex w-full items-center gap-2 rounded-xl border border-[#d8e4e3] bg-[#eef4f3] px-3 py-2 text-left text-[10.5px] leading-4 text-deep transition-colors hover:border-seaglass"
            >
              <Sparkles className="h-3.5 w-3.5 shrink-0 text-teal" />
              <span className="min-w-0 flex-1">
                <span className="font-semibold">Use the house template</span>
                <span className="block text-muted">
                  {template.durationMinutes} min · {template.points} pts ·{" "}
                  {frequencyLabel(template.interval, template.unit)}
                </span>
              </span>
              <span className="shrink-0 font-semibold text-teal">Use</span>
            </button>
          )}
        </Field>

        <input type="hidden" name="notes" value={finalNotes ?? ""} />
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Category" htmlFor="task-category">
          <select
            id="task-category"
            value={category}
            onChange={(event) =>
              setCategory(event.target.value as TaskCategory)
            }
            className={selectClass}
          >
            {CATEGORY_ORDER.map((value) => (
              <option key={value} value={value}>
                {CATEGORY_META[value].label}
              </option>
            ))}
          </select>
        </Field>

        <Field label="Area" htmlFor="task-room" hint="Optional">
          <div className="relative">
            <MapPin className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
            <select
              id="task-room"
              name="room_id"
              value={roomId}
              onChange={(event) => setRoomId(event.target.value)}
              className={cn(selectClass, "pl-9")}
            >
              <option value="">No area</option>
              {rooms.map((room) => (
                <option key={room.id} value={room.id}>
                  {room.name}
                </option>
              ))}
            </select>
          </div>
        </Field>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <p className="mb-2 text-[12px] font-semibold uppercase tracking-[0.12em] text-muted">
            Points
          </p>
          <div className="flex items-center gap-2">
            <div className="relative flex-1">
              <Star className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 fill-[#d3a35d] text-[#d3a35d]" />
              <input
                type="number"
                name="points"
                min={1}
                max={1000}
                required
                value={points}
                onChange={(event) => setPoints(Number(event.target.value))}
                className={cn(inputClass, "pl-9")}
                aria-label="Points for this task"
              />
            </div>
            <div className="flex max-w-[180px] flex-wrap justify-end gap-1">
              {POINT_OPTIONS.slice(0, 4).map((option) => (
                <button
                  key={option}
                  type="button"
                  onClick={() => setPoints(option)}
                  className={cn(
                    "rounded-lg px-2 py-1 text-[10px] font-semibold transition-colors",
                    points === option
                      ? "bg-teal text-white"
                      : "bg-mist text-muted hover:text-deep",
                  )}
                >
                  {option}
                </button>
              ))}
            </div>
          </div>
        </div>

        <Field label="How long?" htmlFor="task-duration" hint="Optional">
          <div className="relative">
            <Clock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
            <input
              id="task-duration"
              type="number"
              name="duration_minutes"
              min={1}
              max={1440}
              placeholder="e.g. 15"
              value={duration}
              onChange={(event) =>
                setDuration(
                  event.target.value === "" ? "" : Number(event.target.value),
                )
              }
              className={cn(inputClass, "pl-9 pr-12")}
            />
            <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[10px] font-medium text-muted">
              min
            </span>
          </div>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {DURATION_OPTIONS.slice(0, 5).map((option) => (
              <button
                key={option}
                type="button"
                onClick={() => setDuration(option)}
                className={cn(
                  "rounded-lg px-2 py-1 text-[10px] font-semibold transition-colors",
                  duration === option
                    ? "bg-teal text-white"
                    : "bg-mist text-muted hover:text-deep",
                )}
              >
                {option}m
              </button>
            ))}
            {duration !== "" && (
              <button
                type="button"
                onClick={() => setDuration("")}
                className="rounded-lg px-2 py-1 text-[10px] font-semibold text-clay hover:bg-[#f5eae6]"
              >
                Clear
              </button>
            )}
          </div>
        </Field>

        <Field label="Due date" htmlFor="task-due" hint="Optional">
          <DatePicker
            id="task-due"
            name="due_date"
            value={dueDate}
            onChange={setDueDate}
          />
          <div className="mt-2 flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => setQuickDate(today)}
              className="rounded-lg bg-mist px-2.5 py-1 text-[10px] font-semibold text-muted hover:text-deep"
            >
              Today
            </button>
            <button
              type="button"
              onClick={() => setQuickDate(toDateKey(addDays(new Date(), 1)))}
              className="rounded-lg bg-mist px-2.5 py-1 text-[10px] font-semibold text-muted hover:text-deep"
            >
              Tomorrow
            </button>
            <button
              type="button"
              onClick={() => setQuickDate(toDateKey(addDays(new Date(), 7)))}
              className="rounded-lg bg-mist px-2.5 py-1 text-[10px] font-semibold text-muted hover:text-deep"
            >
              Next week
            </button>
            {dueDate && (
              <button
                type="button"
                onClick={() => setQuickDate("")}
                className="rounded-lg px-2.5 py-1 text-[10px] font-semibold text-clay hover:bg-[#f5eae6]"
              >
                Clear
              </button>
            )}
          </div>
        </Field>
      </div>

      <div>
        <div className="mb-2 flex items-center justify-between gap-3">
          <p className="text-[12px] font-semibold uppercase tracking-[0.12em] text-muted">
            Who owns this?
          </p>
          <span className="inline-flex items-center gap-1 text-[10px] text-muted">
            <Users className="h-3 w-3" />
            {selectedMembers.length
              ? `${selectedMembers.length} assigned`
              : "Anyone can pick it up"}
          </span>
        </div>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {members.map((member) => {
            const selected = selectedMembers.includes(member.id);
            return (
              <button
                key={member.id}
                type="button"
                onClick={() => toggleMember(member.id)}
                className={cn(
                  "flex items-center gap-2 rounded-xl border p-2.5 text-left transition-all",
                  selected
                    ? "border-deep bg-deep text-white"
                    : "border-line bg-paper text-deep hover:border-seaglass hover:bg-wash",
                )}
              >
                <Avatar member={member} size="sm" ring={selected} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[12px] font-semibold">
                    {member.display_name}
                  </span>
                  <span
                    className={cn(
                      "block text-[10px] capitalize",
                      selected ? "text-white/80" : "text-muted",
                    )}
                  >
                    {member.role}
                  </span>
                </span>
                <span
                  className={cn(
                    "flex h-4 w-4 items-center justify-center rounded-full border",
                    selected
                      ? "border-white/60 bg-white text-deep"
                      : "border-line text-transparent",
                  )}
                >
                  <Check className="h-2.5 w-2.5" strokeWidth={3} />
                </span>
              </button>
            );
          })}
        </div>
        {selectedMembers.map((memberId) => (
          <input
            key={memberId}
            type="hidden"
            name="assignees"
            value={memberId}
          />
        ))}
      </div>

      <div className="rounded-2xl border border-line bg-wash/50">
        <button
          type="button"
          onClick={() => setRepeatOpen((value) => !value)}
          aria-expanded={repeatOpen}
          className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left"
        >
          <span className="flex min-w-0 items-center gap-2.5">
            <Repeat className="h-4 w-4 shrink-0 text-teal" aria-hidden="true" />
            <span className="min-w-0">
              <span className="block text-[12px] font-semibold text-deep">
                Repeat &amp; schedule
              </span>
              <span className="block truncate text-[10.5px] text-muted">
                {repeatSummary}
              </span>
            </span>
          </span>
          <ChevronDown
            className={cn(
              "h-4 w-4 shrink-0 text-muted transition-transform",
              repeatOpen && "rotate-180",
            )}
            aria-hidden="true"
          />
        </button>
        {repeatOpen && (
          <div className="border-t border-line/70 p-4">
        <div className="mt-2.5 grid grid-cols-3 gap-1 rounded-xl border border-line bg-paper p-1">
          {(
            [
              ["once", "One-off"],
              ["repeat", "Repeats"],
              ["seasonal", "Seasonal"],
            ] as const
          ).map(([value, label]) => (
            <button
              key={value}
              type="button"
              onClick={() => chooseMode(value)}
              className={cn(
                "flex items-center justify-center gap-1 rounded-lg px-2 py-2 text-[11px] font-semibold transition-colors",
                mode === value
                  ? "bg-deep text-white shadow-sm"
                  : "text-muted hover:text-deep",
              )}
              aria-pressed={mode === value}
            >
              {value === "seasonal" && <Leaf className="h-3 w-3" />}
              {label}
            </button>
          ))}
        </div>

        {mode === "once" && (
          <p className="mt-2.5 text-[10.5px] leading-4 text-muted">
            A single task. Once it is ticked off it leaves the list.
          </p>
        )}

        {mode === "repeat" && (
          <>
            <div className="mt-2.5 flex flex-wrap gap-1.5">
              {FREQUENCY_PRESETS.map((preset) => {
                const active =
                  freqInterval === preset.interval && freqUnit === preset.unit;
                return (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => setFrequency(preset.interval, preset.unit)}
                    className={cn(
                      "rounded-lg px-2.5 py-1.5 text-[10.5px] font-semibold transition-colors",
                      active
                        ? "bg-deep text-white"
                        : "bg-paper text-muted hover:text-deep",
                    )}
                  >
                    {preset.label}
                  </button>
                );
              })}
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-2 text-[11px] text-muted">
              <span>Or every</span>
              <input
                type="number"
                min={1}
                max={365}
                value={freqInterval ?? 1}
                onChange={(event) => {
                  const value = Number(event.target.value);
                  setFrequency(
                    Number.isFinite(value) && value > 0 ? value : 1,
                    freqUnit ?? "week",
                  );
                }}
                className="h-8 w-14 rounded-lg border border-line bg-paper px-2 text-center text-[12px] text-deep focus:border-teal focus:outline-none"
                aria-label="Repeat interval"
              />
              <select
                value={freqUnit ?? "week"}
                onChange={(event) =>
                  setFrequency(freqInterval ?? 1, event.target.value as FrequencyUnit)
                }
                className="h-8 rounded-lg border border-line bg-paper px-2 text-[11px] text-deep focus:border-teal focus:outline-none"
                aria-label="Repeat unit"
              >
                <option value="day">day(s)</option>
                <option value="week">week(s)</option>
                <option value="month">month(s)</option>
                <option value="year">year(s)</option>
              </select>
            </div>

            <div className="mt-4 rounded-xl border border-line bg-paper p-3">
              <label
                htmlFor="task-fixed-day"
                className="flex cursor-pointer items-start gap-2.5"
              >
                <input
                  id="task-fixed-day"
                  type="checkbox"
                  checked={freqWeekday !== null}
                  onChange={(event) => toggleFixedDay(event.target.checked)}
                  className="mt-0.5 h-4 w-4 shrink-0 accent-[#2f625f]"
                />
                <span className="min-w-0">
                  <span className="flex items-center gap-1.5 text-[11px] font-semibold text-deep">
                    <CalendarDays className="h-3.5 w-3.5 text-teal" />
                    Must be done on a specific day
                  </span>
                  <span className="mt-0.5 block text-[10px] leading-4 text-muted">
                    Keeps this task tied to its weekday. If that day passes, it
                    stays on your list as missed until someone completes it,
                    and the next one keeps the same day.
                  </span>
                </span>
              </label>

              {freqWeekday !== null && (
                <div className="mt-3">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-[10.5px] font-semibold uppercase tracking-[0.12em] text-muted">
                      Required weekday
                    </p>
                    <button
                      type="button"
                      onClick={() => setFreqWeekday(null)}
                      className="text-[10px] font-semibold text-teal hover:text-deep"
                    >
                      Turn off
                    </button>
                  </div>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {WEEKDAY_OPTIONS.map((day) => {
                      const active = freqWeekday === day.value;
                      return (
                        <button
                          key={day.value}
                          type="button"
                          onClick={() => chooseWeekday(day.value)}
                          aria-pressed={active}
                          className={cn(
                            "min-w-10 rounded-lg px-2 py-1.5 text-[10.5px] font-semibold transition-colors",
                            active
                              ? "bg-teal text-white"
                              : "bg-wash text-muted hover:text-deep",
                          )}
                        >
                          {day.short}
                        </button>
                      );
                    })}
                  </div>
                  <p className="mt-2 text-[10px] font-semibold leading-4 text-teal">
                    {frequencyLabel(
                      freqInterval ?? 1,
                      freqUnit ?? "week",
                      freqWeekday,
                      null,
                    )}{" "}
                    · Next one lands on{" "}
                    {formatDate(
                      nextScheduledDate(new Date(), freqWeekday, null, true) ??
                        today,
                      { weekday: "long", day: "numeric", month: "short" },
                    )}
                    .
                  </p>
                </div>
              )}

              <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-line pt-3 text-[11px] text-muted">
                <label htmlFor="task-monthday">Or fixed to day of month</label>
                <input
                  id="task-monthday"
                  type="number"
                  min={1}
                  max={31}
                  value={freqMonthday}
                  onChange={(event) =>
                    chooseMonthday(
                      event.target.value === ""
                        ? ""
                        : Number(event.target.value),
                    )
                  }
                  placeholder="e.g. 15"
                  className="h-8 w-16 rounded-lg border border-line bg-paper px-2 text-center text-[12px] text-deep focus:border-teal focus:outline-none"
                />
                {freqMonthday !== "" && (
                  <button
                    type="button"
                    onClick={() => setFreqMonthday("")}
                    className="text-[10px] font-semibold text-teal hover:text-deep"
                  >
                    Clear
                  </button>
                )}
              </div>

              <p className="mt-2 text-[10px] leading-4 text-muted">
                {freqWeekday !== null
                  ? `Fixed-day commitment: must be done on ${WEEKDAY_OPTIONS.find((day) => day.value === freqWeekday)?.long ?? "its day"}. It stays visible if that day is missed.`
                  : freqMonthday !== ""
                    ? `Fixed-day commitment: next one lands on ${formatDate(
                        nextMonthdayDate(new Date(), Number(freqMonthday), true),
                        { day: "numeric", month: "short" },
                      )}.`
                    : "Leave this off for a flexible recurring task that can land on any day."}
              </p>
            </div>
          </>
        )}

        {mode === "seasonal" && (
          <>
            <div className="mt-3 grid grid-cols-4 gap-1.5 sm:grid-cols-6">
              {MONTH_LABELS.map((label, index) => {
                const month = index + 1;
                const active = season.includes(month);
                return (
                  <button
                    key={label}
                    type="button"
                    onClick={() => toggleMonth(month)}
                    className={cn(
                      "rounded-lg border px-1 py-1.5 text-[10.5px] font-semibold transition-colors",
                      active
                        ? "border-teal bg-teal text-white"
                        : "border-line bg-paper text-muted hover:border-seaglass hover:text-deep",
                    )}
                    aria-pressed={active}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
            <p className="mt-2 text-[10.5px] leading-4 text-muted">
              {season.length === 0
                ? "Pick at least one month for a seasonal task."
                : "It only asks for attention during the months you pick."}
            </p>
          </>
        )}

        <p className="mt-2 flex items-center gap-1.5 text-[10px] leading-4 text-muted">
          <Sparkles className="h-3 w-3 shrink-0 text-teal" />
          Priority is automatic. It rises with the time since this was last done
          against its rhythm.
        </p>
          </div>
        )}
      </div>

      <div className="rounded-2xl border border-line bg-wash/50">
        <button
          type="button"
          onClick={() => setDependenciesOpen((value) => !value)}
          aria-expanded={dependenciesOpen}
          className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left"
        >
          <span className="min-w-0">
            <span className="block text-[12px] font-semibold text-deep">
              Dependencies
            </span>
            <span className="block truncate text-[10.5px] text-muted">
              {dependencies.length > 0
                ? `${dependencies.length} required first`
                : "Optional · tasks that must happen first"}
            </span>
          </span>
          <ChevronDown
            className={cn(
              "h-4 w-4 shrink-0 text-muted transition-transform",
              dependenciesOpen && "rotate-180",
            )}
            aria-hidden="true"
          />
        </button>
        {dependenciesOpen && (
          <div className="border-t border-line/70 p-4">
          <p className="text-[12px] font-semibold text-deep">
            Needs to happen after
          </p>
          <p className="mt-1 text-[10.5px] leading-4 text-muted">
            Pick tasks that must be finished before this one — for example
            grocery shopping before putting groceries away, or vacuuming before
            mopping.
          </p>
          {dependencyCandidates.length === 0 ? (
            <p className="mt-3 rounded-xl bg-paper px-3 py-2.5 text-[11px] text-muted">
              No other tasks are available to depend on yet.
            </p>
          ) : (
            <div className="mt-3 max-h-44 space-y-1.5 overflow-y-auto pr-1">
              {dependencyCandidates.map((option) => {
                const selected = dependencies.includes(option.id);
                return (
                  <button
                    key={option.id}
                    type="button"
                    onClick={() => toggleDependency(option.id)}
                    aria-pressed={selected}
                    className={cn(
                      "flex w-full items-center gap-2 rounded-xl border px-2.5 py-2 text-left transition-colors",
                      selected
                        ? "border-teal bg-paper"
                        : "border-line bg-paper/60 hover:border-seaglass",
                    )}
                  >
                    <span
                      className={cn(
                        "flex h-4 w-4 shrink-0 items-center justify-center rounded border",
                        selected
                          ? "border-teal bg-teal text-white"
                          : "border-line text-transparent",
                      )}
                    >
                      <Check className="h-2.5 w-2.5" strokeWidth={3} />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[11.5px] font-semibold text-deep">
                        {option.title}
                        {option.status === "done" && (
                          <span className="ml-1 text-[10px] font-medium text-muted">
                            · Done
                          </span>
                        )}
                      </span>
                      <span className="block truncate text-[10px] text-muted">
                        {option.room ? (
                          <>
                            <AppEmoji
                              emoji={option.room.emoji}
                              fallback={option.room.name
                                .trim()
                                .charAt(0)
                                .toUpperCase()}
                            />{" "}
                            {option.room.name}
                          </>
                        ) : (
                          "Whole house"
                        )}
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>
          )}
          {dependencies.length > 0 && (
            <p className="mt-2 text-[10px] leading-4 text-muted">
              This task can’t be checked off until the selected tasks are done.
            </p>
          )}
          </div>
        )}
      </div>

      {task?.status === "done" && (
        <p className="text-[10.5px] leading-4 text-muted">
          This task is done. Saving changes reopens it as an open task.
        </p>
      )}
      <ActionMessage state={state} />
      {actionMessage && (
        <p className="rounded-xl bg-[#f7eae5] px-3.5 py-2.5 text-[12px] text-[#98543f]">
          {actionMessage}
        </p>
      )}

      <div className="flex flex-col-reverse gap-2 border-t border-line pt-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-2">
          {task?.status === "done" && (
            <Button
              type="button"
              variant="soft"
              size="sm"
              disabled={actionPending}
              onClick={() =>
                startAction(async () => {
                  setActionMessage(null);
                  const result = await reopenTaskAction(task.id);
                  if (result?.error) setActionMessage(result.error);
                  else onDone(result?.success);
                })
              }
            >
              {actionPending ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <RotateCcw className="h-3.5 w-3.5" />
              )}
              Reopen
            </Button>
          )}
          {task && (
            <Button
              type="button"
              variant="danger"
              size="sm"
              disabled={actionPending}
              onClick={() => {
                if (
                  !window.confirm(
                    `Remove “${task.title}”? This cannot be undone.`,
                  )
                ) {
                  return;
                }
                startAction(async () => {
                  setActionMessage(null);
                  const formData = new FormData();
                  formData.set("taskId", task.id);
                  const result = await deleteTaskAction(null, formData);
                  if (result?.error) setActionMessage(result.error);
                  else onDone(result?.success);
                });
              }}
            >
              {actionPending ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Trash2 className="h-3.5 w-3.5" />
              )}
              Delete
            </Button>
          )}
        </div>
        <div className="flex items-center gap-2 sm:justify-end">
          <Button type="button" variant="ghost" onClick={() => onDone()}>
            Cancel
          </Button>
          <Button type="submit" disabled={pending}>
            {pending ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : isEditing ? (
              <Check className="h-4 w-4" />
            ) : (
              <Plus className="h-4 w-4" />
            )}
            {isEditing ? "Save changes" : "Add to the house"}
          </Button>
        </div>
      </div>

      {selectedMembers.length > 0 && !isEditing && (
        <p className="text-center text-[10px] text-muted">
          Selected people will see this on their own screen.
        </p>
      )}

      {task && (
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 border-t border-line pt-4 text-[10px] text-muted">
          <span>
            Added {new Date(task.created_at).toLocaleDateString("en-GB")}
          </span>
          {task.status === "done" && task.completed_at && (
            <>
              <span className="h-0.5 w-0.5 rounded-full bg-seaglass" />
              <span>
                Finished {new Date(task.completed_at).toLocaleDateString("en-GB")}
              </span>
            </>
          )}
        </div>
      )}
    </form>
  );
}
