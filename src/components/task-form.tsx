"use client";

import { useEffect, useState, useTransition } from "react";
import { useActionState } from "react";
import {
  CalendarDays,
  Check,
  Clock,
  Leaf,
  Loader2,
  MapPin,
  Plus,
  Repeat,
  RotateCcw,
  Share2,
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
  cleanNotes,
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
import { suggestTaskTemplate } from "@/lib/room-catalog";
import {
  Avatar,
  Button,
  Field,
  inputClass,
  selectClass,
  textareaClass,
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
}: {
  task?: Task;
  members: HouseholdMember[];
  rooms: Room[];
  currentMember: HouseholdMember;
  onDone: () => void;
  canEdit?: boolean;
  defaultRoomId?: string;
  /** All household tasks available to pick as prerequisites. */
  dependencyOptions?: Task[];
}) {
  const isEditing = Boolean(task);
  const action = isEditing ? updateTaskAction : createTaskAction;
  const [state, formAction, pending] = useActionState(action, null);
  const [actionPending, startAction] = useTransition();
  const [actionMessage, setActionMessage] = useState<string | null>(null);

  const [title, setTitle] = useState(task?.title ?? "");
  const [notes, setNotes] = useState(cleanNotes(task?.notes) ?? "");
  const [season, setSeason] = useState<number[]>(() =>
    seasonMonths(task?.notes),
  );
  const [snoozeUntil] = useState<string | null>(() =>
    snoozedUntil(task?.notes),
  );
  const [shareOnFeed, setShareOnFeed] = useState(() =>
    task ? taskSharesToFeed(task.notes) : true,
  );
  const [category, setCategory] = useState<TaskCategory>(
    task?.category ?? "cleaning",
  );
  const [status, setStatus] = useState<"todo" | "in_progress">(
    task?.status === "in_progress" ? "in_progress" : "todo",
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

  useEffect(() => {
    if (state?.success) onDone();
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
  };

  const today = toDateKey(new Date());
  const isSeasonal = mode === "seasonal";
  const finalNotes = composeTaskNotes(notes, {
    seasonMonths: isSeasonal ? season : [],
    snoozedUntil: snoozeUntil,
    shareToFeed: shareOnFeed,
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
        if (a.status === "done" && b.status !== "done") return 1;
        if (b.status === "done" && a.status !== "done") return -1;
        return a.title.localeCompare(b.title);
      });
  })();

  if (!canEdit && task) {
    return (
      <div className="space-y-5">
        <div className="rounded-2xl bg-wash p-4">
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted">
            {CATEGORY_META[task.category].label}
          </p>
          <p className="mt-1.5 text-sm leading-6 text-deep">
            {cleanNotes(task.notes) || "No notes on this one yet."}
          </p>
        </div>
        <div className="grid gap-4 text-sm sm:grid-cols-2">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted">
              Area
            </p>
            <p className="mt-1 text-deep">
              {task.room ? `${task.room.emoji} ${task.room.name}` : "No area"}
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
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted">
              Feed
            </p>
            <p className="mt-1 flex items-center gap-1.5 text-deep">
              <Share2 className="h-4 w-4 text-teal" />
              {taskSharesToFeed(task.notes)
                ? "Finishing it shares a win"
                : "Kept off the feed"}
            </p>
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
    <form action={formAction} className="space-y-6">
      {task && <input type="hidden" name="taskId" value={task.id} />}
      <input type="hidden" name="category" value={category} />
      <input type="hidden" name="priority" value="medium" />
      <input type="hidden" name="status" value={status} />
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

      <div className="space-y-4">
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

        <Field label="Any notes?" htmlFor="task-notes" hint="Optional">
          <textarea
            id="task-notes"
            maxLength={3800}
            value={notes}
            onChange={(event) => setNotes(event.target.value)}
            placeholder="Anything useful to know before someone starts…"
            className={textareaClass}
          />
        </Field>
        <input type="hidden" name="notes" value={finalNotes ?? ""} />

        <label className="flex cursor-pointer items-start gap-3 rounded-2xl border border-line bg-paper p-3.5">
          <input
            type="checkbox"
            checked={shareOnFeed}
            onChange={(event) => setShareOnFeed(event.target.checked)}
            className="mt-0.5 h-4 w-4 shrink-0 accent-[#2f625f]"
          />
          <span className="min-w-0">
            <span className="flex items-center gap-1.5 text-[12px] font-semibold text-deep">
              <Share2 className="h-3.5 w-3.5 text-teal" />
              Share this win on the Feed
            </span>
            <span className="mt-0.5 block text-[10.5px] leading-4 text-muted">
              When someone finishes this job, it appears on the Feed. Turn this
              off for private jobs or routine upkeep you would rather keep
              quiet.
            </span>
          </span>
        </label>
      </div>

      <div>
        <p className="mb-2 text-[12px] font-semibold uppercase tracking-[0.12em] text-muted">
          Category
        </p>
        <div className="flex flex-wrap gap-2">
          {CATEGORY_ORDER.map((value) => {
            const meta = CATEGORY_META[value];
            return (
              <button
                key={value}
                type="button"
                onClick={() => setCategory(value)}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[12px] font-medium transition-all",
                  category === value
                    ? "border-deep bg-deep text-white"
                    : "border-line bg-paper text-muted hover:border-seaglass hover:text-deep",
                )}
              >
                <span aria-hidden="true">{meta.emoji}</span>
                {meta.label}
              </button>
            );
          })}
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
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
                  {room.emoji} {room.name}
                </option>
              ))}
            </select>
          </div>
        </Field>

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
                aria-label="Points for this job"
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
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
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
          <div className="relative">
            <CalendarDays className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
            <input
              id="task-due"
              type="date"
              name="due_date"
              value={dueDate}
              onChange={(event) => setDueDate(event.target.value)}
              className={cn(inputClass, "pl-9")}
            />
          </div>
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

      <div className="rounded-2xl border border-line bg-wash/60 p-4">
        <div className="flex items-center justify-between gap-3">
          <p className="flex items-center gap-1.5 text-[12px] font-semibold uppercase tracking-[0.12em] text-muted">
            <Repeat className="h-3.5 w-3.5" />
            When does it come round?
          </p>
          <span className="text-[10px] font-medium text-teal">
            {isSeasonal
              ? seasonalLabel(season)
              : frequencyLabel(
                  freqInterval,
                  freqUnit,
                  freqWeekday,
                  freqMonthday === "" ? null : freqMonthday,
                )}
          </span>
        </div>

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
            A single job. Once it is ticked off it leaves the list.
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
                    Keeps this job tied to its weekday. If that day passes, it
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
                    : "Leave this off for a flexible recurring job that can land on any day."}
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
                ? "Pick at least one month for a seasonal job."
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

      <div>
        <div className="mb-2 flex items-center justify-between gap-3">
          <p className="text-[12px] font-semibold uppercase tracking-[0.12em] text-muted">
            Dependencies
          </p>
          <span className="text-[10px] font-medium text-muted">
            {dependencies.length > 0
              ? `${dependencies.length} required first`
              : "Optional"}
          </span>
        </div>
        <div className="rounded-2xl border border-line bg-wash/60 p-4">
          <p className="text-[12px] font-semibold text-deep">
            Needs to happen after
          </p>
          <p className="mt-1 text-[10.5px] leading-4 text-muted">
            Pick jobs that must be finished before this one — for example
            grocery shopping before putting groceries away, or vacuuming before
            mopping.
          </p>
          {dependencyCandidates.length === 0 ? (
            <p className="mt-3 rounded-xl bg-paper px-3 py-2.5 text-[11px] text-muted">
              No other jobs are available to depend on yet.
            </p>
          ) : (
            <div className="mt-3 max-h-56 space-y-1.5 overflow-y-auto pr-1">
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
                        {option.room
                          ? `${option.room.emoji} ${option.room.name}`
                          : "Whole house"}
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>
          )}
          {dependencies.length > 0 && (
            <p className="mt-2 text-[10px] leading-4 text-muted">
              This job can’t be checked off until the selected jobs are done.
            </p>
          )}
        </div>
      </div>

      <div>
        <p className="mb-2 text-[12px] font-semibold uppercase tracking-[0.12em] text-muted">
          Status
        </p>
        <div className="grid grid-cols-2 rounded-xl border border-line bg-wash p-1">
          {(["todo", "in_progress"] as const).map((value) => (
            <button
              key={value}
              type="button"
              onClick={() => setStatus(value)}
              className={cn(
                "rounded-lg px-2 py-2 text-[11px] font-semibold capitalize transition-all",
                status === value
                  ? "bg-paper text-deep shadow-sm"
                  : "text-muted hover:text-deep",
              )}
            >
              {value === "todo" ? "To do" : "In progress"}
            </button>
          ))}
        </div>
        {task?.status === "done" && (
          <p className="mt-2 text-[10px] leading-4 text-muted">
            This task is done. Saving changes reopens it as “To do”.
          </p>
        )}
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
                  else onDone();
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
                if (!window.confirm("Remove this task? This cannot be undone.")) {
                  return;
                }
                startAction(async () => {
                  setActionMessage(null);
                  const formData = new FormData();
                  formData.set("taskId", task.id);
                  const result = await deleteTaskAction(null, formData);
                  if (result?.error) setActionMessage(result.error);
                  else onDone();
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
          <Button type="button" variant="ghost" onClick={onDone}>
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
