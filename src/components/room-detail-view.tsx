"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import dynamic from "next/dynamic";
import {
  ArrowLeft,
  CalendarDays,
  Check,
  Clock,
  Leaf,
  Loader2,
  Pencil,
  Plus,
  Repeat,
  Star,
} from "lucide-react";
import {
  completeTaskAction,
  completeTaskFormAction,
} from "@/app/actions/tasks";
import { addSuggestedTaskAction } from "@/app/actions/rooms";
import { AreaEditModal } from "@/components/area-edit-modal";
import { CompletionPicker } from "@/components/completion-picker";
import { SharedCompletionControl } from "@/components/shared-completion-control";
import { Modal } from "@/components/modal";

// Load the full task form only when the editor modal is opened.
const TaskForm = dynamic(
  () => import("@/components/task-form").then((mod) => mod.TaskForm),
  {
    loading: () => (
      <div className="space-y-3 py-2" role="status" aria-live="polite">
        <div className="h-4 w-28 animate-pulse rounded-full bg-mist" />
        <div className="h-11 w-full animate-pulse rounded-xl bg-mist/70" />
        <div className="h-11 w-full animate-pulse rounded-xl bg-mist/70" />
        <span className="sr-only">Loading task form…</span>
      </div>
    ),
  },
);
import {
  AttentionBar,
  AvatarStack,
  Button,
  ButtonLink,
  Card,
  EmptyState,
  PointsPill,
  attentionTone,
} from "@/components/ui";
import {
  canCompleteTask,
  canCreateTask,
  canEditTask,
  isAdmin,
  isAdult,
} from "@/lib/permissions";
import type { Household, HouseholdMember, Room, Task } from "@/lib/types";
import {
  blockingDependencyTasks,
  cn,
  effectiveDuration,
  expectedDueDateKey,
  fixedDayCommitmentLabel,
  fixedDayStatusLabel,
  formatDateTime,
  formatMinutes,
  frequencyLabel,
  isFixedDayTask,
  roomHeat,
  seasonMonths,
  seasonalLabel,
  sortByHeat,
  taskDependencyTasks,
  taskFrequencyLabel,
  taskHeat,
  tasksForView,
  todayKey,
  type TaskVisibilityView,
} from "@/lib/utils";
import { suggestionForRoomName } from "@/lib/room-catalog";
import { useSharedDeviceMode } from "@/lib/use-shared-device";

function RoomTaskCard({
  task,
  allTasks,
  household,
  currentMember,
  members,
  sharedDeviceMode,
  returnTo,
  onEdit,
}: {
  task: Task;
  allTasks: Task[];
  household: Household;
  currentMember: HouseholdMember;
  members: HouseholdMember[];
  sharedDeviceMode: boolean;
  returnTo: string;
  onEdit: () => void;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [chooserOpen, setChooserOpen] = useState(false);

  const isDone = task.status === "done";
  const heat = taskHeat(task);
  const tone = attentionTone(heat.score);
  const canCompletePermission =
    canCompleteTask(currentMember, household, task) ||
    (sharedDeviceMode && isAdult(currentMember));
  const blockingDependencies = blockingDependencyTasks(task, allTasks);
  const dependencyTasks = taskDependencyTasks(task, allTasks);
  const canComplete = canCompletePermission && blockingDependencies.length === 0;
  const canEdit = canEditTask(currentMember, household, task, currentMember.user_id ?? "");
  const months = seasonMonths(task.notes);
  const fixedCommitment = fixedDayCommitmentLabel(task);
  const fixedStatus = fixedDayStatusLabel(task);
  const completedBy = task.completed_by
    ? members.find((member) => member.id === task.completed_by)
    : undefined;

  const complete = (
    targetMemberId = currentMember.id,
    sharedDevice = false,
  ) => {
    setError(null);
    startTransition(async () => {
      // Credit the member who actually completed the task; the original
      // assignees stay on the task (and on its next occurrence).
      const result = await completeTaskAction(
        task.id,
        targetMemberId,
        sharedDevice,
      );
      if (result?.error) setError(result.error);
      else router.refresh();
    });
  };

  return (
    <Card className={cn("p-4", isDone && "opacity-75")}>
      <div className="flex items-start gap-3">
        {sharedDeviceMode && canComplete && !isDone && !pending ? (
          <SharedCompletionControl
            taskId={task.id}
            members={members}
            returnTo={returnTo}
            align="left"
            label={`Complete ${task.title}`}
            className="tap-target mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full border-2 border-seaglass bg-paper text-teal transition-colors hover:border-teal hover:bg-teal hover:text-white"
            onPick={() => setChooserOpen(true)}
          >
            <Check className="h-3.5 w-3.5" strokeWidth={2.8} />
          </SharedCompletionControl>
        ) : (
          <form action={completeTaskFormAction} className="shrink-0">
            <input type="hidden" name="taskId" value={task.id} />
            <input type="hidden" name="returnTo" value={returnTo} />
            <button
              type="submit"
              onClick={(event) => {
                event.preventDefault();
                if (sharedDeviceMode) setChooserOpen(true);
                else complete();
              }}
              disabled={pending || isDone || !canComplete}
              aria-label={
                isDone
                  ? `${task.title} completed`
                  : canComplete
                    ? `Complete ${task.title}`
                    : blockingDependencies.length > 0
                      ? `${task.title} is waiting for ${blockingDependencies
                          .map((dependency) => dependency.title)
                          .join(", ")}`
                      : `Complete ${task.title}`
              }
              className={cn(
                "tap-target mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full border-2 transition-colors",
                isDone
                  ? "border-teal bg-teal text-white"
                  : canComplete
                    ? "border-seaglass bg-paper text-teal hover:border-teal hover:bg-teal hover:text-white"
                    : "cursor-not-allowed border-line bg-wash text-muted/50",
              )}
            >
              {pending ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin text-teal" />
              ) : (
                <Check className="h-3.5 w-3.5" strokeWidth={2.8} />
              )}
            </button>
          </form>
        )}

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="min-w-0">
              <p
                className={cn(
                  "text-[14px] font-semibold text-deep",
                  isDone && "line-through decoration-seaglass text-muted",
                )}
              >
                {task.title}
              </p>
              <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px] text-muted">
                <span>{heat.lastDoneLabel}</span>
                {months.length > 0 ? (
                  <>
                    <span className="h-0.5 w-0.5 rounded-full bg-seaglass" />
                    <span className="inline-flex items-center gap-1">
                      <Leaf className="h-3 w-3" />
                      {seasonalLabel(months)}
                    </span>
                  </>
                ) : (
                  task.frequency_interval &&
                  task.frequency_unit && (
                    <>
                      <span className="h-0.5 w-0.5 rounded-full bg-seaglass" />
                      <span className="inline-flex items-center gap-1">
                        <Repeat className="h-3 w-3" />
                        {taskFrequencyLabel(task)}
                      </span>
                    </>
                  )
                )}
                {!isDone && fixedCommitment && (
                  <>
                    <span className="h-0.5 w-0.5 rounded-full bg-seaglass" />
                    <span
                      className={cn(
                        "inline-flex items-center gap-1 font-semibold",
                        heat.missedFixedDay ? "text-clay" : "text-deep",
                      )}
                    >
                      <CalendarDays className="h-3 w-3" />
                      {fixedStatus ?? fixedCommitment}
                    </span>
                  </>
                )}
                {!isDone && dependencyTasks.length > 0 && (
                  <>
                    <span className="h-0.5 w-0.5 rounded-full bg-seaglass" />
                    <span
                      className={cn(
                        "inline-flex items-center gap-1 font-semibold",
                        blockingDependencies.length > 0
                          ? "text-clay"
                          : "text-muted",
                      )}
                    >
                      {blockingDependencies.length > 0 ? "Waiting for " : "After "}
                      {dependencyTasks
                        .map((dependency) => dependency.title)
                        .join(", ")}
                    </span>
                  </>
                )}
                <span className="h-0.5 w-0.5 rounded-full bg-seaglass" />
                <span className="inline-flex items-center gap-1">
                  <Clock className="h-3 w-3" />
                  {formatMinutes(effectiveDuration(task))}
                </span>
                {task.assignees.length > 0 && (
                  <>
                    <span className="h-0.5 w-0.5 rounded-full bg-seaglass" />
                    <span className="truncate">Assigned to {task.assignees.map((p) => p.display_name).join(", ")}</span>
                  </>
                )}
                {task.assignees.length === 0 && (
                  <>
                    <span className="h-0.5 w-0.5 rounded-full bg-seaglass" />
                    <span>Unassigned</span>
                  </>
                )}
                {isDone && task.completed_by && (
                  <>
                    <span className="h-0.5 w-0.5 rounded-full bg-seaglass" />
                    <span className="inline-flex items-center gap-1">
                      <Check className="h-3 w-3" strokeWidth={2.6} />
                      Done by{" "}
                      {task.completed_by === currentMember.id
                        ? "you"
                        : (completedBy?.display_name ?? "someone")}
                      {task.completed_at
                        ? ` · ${formatDateTime(task.completed_at)}`
                        : ""}
                    </span>
                  </>
                )}
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-2">
              <PointsPill points={task.points} />
              {task.assignees.length > 0 && (
                <AvatarStack members={task.assignees} max={3} />
              )}
              {canEdit && (
                <button
                  type="button"
                  onClick={onEdit}
                  className="tap-target flex h-8 w-8 items-center justify-center rounded-xl text-muted transition-colors hover:bg-wash hover:text-deep"
                  aria-label={`Edit ${task.title}`}
                >
                  <Pencil className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>

          {!isDone && (
            <div className="mt-3 flex items-center gap-2.5">
              <AttentionBar
                score={heat.score}
                className="flex-1"
                label={`${task.title} due progress`}
              />
              <span className={cn("shrink-0 text-[11px] font-semibold", tone.text)}>
                {heat.label}
              </span>
              {canEdit && !isFixedDayTask(task) && (
                <button
                  type="button"
                  onClick={onEdit}
                  disabled={pending}
                  className="inline-flex shrink-0 items-center gap-1 rounded-full border border-line bg-paper px-2 py-1 text-[10.5px] font-semibold text-muted transition-colors hover:border-seaglass hover:text-deep disabled:opacity-50"
                  title="Move this task to a specific date"
                >
                  <Clock className="h-3 w-3" />
                  Move
                </button>
              )}
            </div>
          )}

          {error && (
            <p className="mt-2 text-[11px] text-clay" role="alert">
              {error}
            </p>
          )}
        </div>
      </div>
      <CompletionPicker
        open={chooserOpen}
        taskTitle={task.title}
        members={members}
        onClose={() => setChooserOpen(false)}
        onSelect={(selected) => {
          setChooserOpen(false);
          complete(selected.id, true);
        }}
      />
    </Card>
  );
}

export function RoomDetailView({
  room,
  tasks,
  allTasks,
  rooms,
  members,
  household,
  currentMember,
  sharedDevice = false,
  todoView = "all",
  completionError,
}: {
  room: Room | null;
  tasks: Task[];
  allTasks?: Task[];
  rooms: Room[];
  members: HouseholdMember[];
  household: Household;
  currentMember: HouseholdMember;
  sharedDevice?: boolean;
  todoView?: TaskVisibilityView;
  completionError?: string;
}) {
  const householdTasks = allTasks ?? tasks;
  const { enabled: sharedDeviceMode } = useSharedDeviceMode(sharedDevice);
  const [modalOpen, setModalOpen] = useState(false);
  const [areaModalOpen, setAreaModalOpen] = useState(false);
  const [editing, setEditing] = useState<Task | undefined>(undefined);
  const [showCompleted, setShowCompleted] = useState(false);
  const [notice, setNotice] = useState<string | null>(
    completionError ?? null,
  );
  const [pickerOpen, setPickerOpen] = useState(false);
  const [pickerPending, setPickerPending] = useState<string | null>(null);
  const [pickerMessage, setPickerMessage] = useState<string | null>(null);
  const [pickerRunning, startPicker] = useTransition();
  const router = useRouter();
  // Areas show the whole household's tasks by default; My Tasks is optional.
  const pathname = usePathname();
  const returnTo = `${pathname}?view=${todoView}`;
  const visibleTasks = tasksForView(tasks, todoView, currentMember.id);
  const openTasks = sortByHeat(visibleTasks.filter((task) => task.status !== "done"));
  const doneTasks = visibleTasks.filter((task) => task.status === "done");
  const heat = roomHeat(tasks);
  const allowCreate = canCreateTask(currentMember, household);

  const suggestion = room ? suggestionForRoomName(room.name) : null;
  const existingTitles = new Set(
    tasks.map((task) => task.title.trim().toLowerCase()),
  );
  const pickable = (suggestion?.tasks ?? []).filter(
    (task) => !existingTitles.has(task.title.trim().toLowerCase()),
  );

  const groups = [
    {
      key: "now",
      label: "Needs doing now",
      hint: "Past its rhythm, missed its fixed day, or due today.",
      tasks: openTasks.filter((task) => {
        const item = taskHeat(task);
        return (
          item.tone === "critical" ||
          item.daysOverdue > 0 ||
          (isFixedDayTask(task) && expectedDueDateKey(task) === todayKey())
        );
      }),
    },
    {
      key: "soon",
      label: "Coming up",
      hint: "Warming up, but not urgent yet.",
      tasks: openTasks.filter((task) => {
        const item = taskHeat(task);
        return (
          item.tone !== "critical" &&
          item.daysOverdue === 0 &&
          (item.tone === "hot" || item.tone === "warm")
        );
      }),
    },
    {
      key: "later",
      label: "On the rhythm",
      hint: "Doing fine for now.",
      tasks: openTasks.filter((task) => {
        const item = taskHeat(task);
        return (
          item.tone !== "critical" &&
          item.daysOverdue === 0 &&
          item.tone !== "hot" &&
          item.tone !== "warm"
        );
      }),
    },
  ].filter((group) => group.tasks.length > 0);

  const addSuggestion = (title: string) => {
    if (!room) return;
    const item = (suggestion?.tasks ?? []).find((task) => task.title === title);
    if (!item) return;
    setPickerPending(title);
    setPickerMessage(null);
    startPicker(async () => {
      const formData = new FormData();
      formData.set("roomId", room.id);
      formData.set("title", item.title);
      formData.set("notes", item.notes ?? "");
      formData.set("category", item.category);
      formData.set("points", String(item.points));
      formData.set("durationMinutes", String(item.durationMinutes));
      formData.set("frequencyInterval", String(item.interval));
      formData.set("frequencyUnit", item.unit);
      const result = await addSuggestedTaskAction(null, formData);
      setPickerPending(null);
      if (result?.error) {
        setPickerMessage(result.error);
        return;
      }
      setPickerMessage(result?.success ?? null);
      router.refresh();
    });
  };

  return (
    <div className="space-y-5">
      {notice && (
        <p
          role="status"
          aria-live="polite"
          className="rounded-xl bg-[#e7f0ef] px-3.5 py-2.5 text-[11.5px] leading-5 text-[#3f6668]"
        >
          {notice}
        </p>
      )}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <ButtonLink href="/app" variant="ghost" size="sm">
            <ArrowLeft className="h-4 w-4" />
            Home
          </ButtonLink>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <nav className="inline-flex rounded-xl border border-line bg-paper p-0.5" aria-label="Task visibility">
            <Link
              href={`/app/areas/${room?.id ?? "whole-house"}?view=mine`}
              aria-current={todoView === "mine" ? "true" : undefined}
              className={cn("inline-flex min-h-11 items-center rounded-[10px] px-3.5 text-[12px] font-semibold transition-colors sm:min-h-9", todoView === "mine" ? "bg-deep text-white shadow-sm" : "text-muted hover:text-deep")}
            >
              My Tasks
            </Link>
            <Link
              href={`/app/areas/${room?.id ?? "whole-house"}?view=all`}
              aria-current={todoView === "all" ? "true" : undefined}
              className={cn("inline-flex min-h-11 items-center rounded-[10px] px-3.5 text-[12px] font-semibold transition-colors sm:min-h-9", todoView === "all" ? "bg-deep text-white shadow-sm" : "text-muted hover:text-deep")}
            >
              All Household Tasks
            </Link>
          </nav>
          {room ? (
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => {
                setPickerMessage(null);
                setPickerOpen(true);
              }}
              disabled={pickable.length === 0}
              title={
                pickable.length === 0
                  ? "Every suggested task for this area is already in the house."
                  : "Pick from the ready-made list for this area"
              }
            >
              <Plus className="h-3.5 w-3.5" />
              Pick from the list
              {pickable.length > 0 && (
                <span className="ml-0.5 rounded-full bg-teal/10 px-1.5 text-[10.5px] text-teal">
                  {pickable.length}
                </span>
              )}
            </Button>
          ) : (
            <ButtonLink href="/app/setup" variant="secondary" size="sm">
              Choose areas
            </ButtonLink>
          )}
          {allowCreate && (
            <Button
              type="button"
              size="sm"
              onClick={() => {
                setEditing(undefined);
                setModalOpen(true);
              }}
            >
              <Plus className="h-3.5 w-3.5" />
              Add task
            </Button>
          )}
        </div>
      </div>

      <Card className="p-5">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-wash text-2xl">
              {room?.emoji ?? "🏠"}
            </span>
            <div>
              <div className="group flex flex-wrap items-center gap-2">
                <h1 className="font-display text-2xl font-medium tracking-[-0.03em] text-deep">
                  {room?.name ?? "Whole house"}
                </h1>
                {room && isAdmin(currentMember) && (
                  <button
                    type="button"
                    className="hover-reveal tap-target flex h-8 w-8 items-center justify-center rounded-lg text-muted transition-opacity hover:bg-mist hover:text-deep"
                    onClick={() => setAreaModalOpen(true)}
                    aria-label="Rename area"
                    title="Rename area"
                  >
                    <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                )}
              </div>
              <p className="text-[11.5px] text-muted">
                {openTasks.length} open {openTasks.length === 1 ? "task" : "tasks"}
                {doneTasks.length > 0 && ` · ${doneTasks.length} done`}
              </p>
            </div>
          </div>
          <div className="w-full sm:w-48">
            <AttentionBar
              score={heat.score}
              className="w-full"
              label={`${room?.name ?? "Whole house"} attention`}
            />
            <p className="mt-1 text-right text-[10.5px] font-semibold text-muted">
              <Star className="mr-1 inline h-3 w-3 fill-[#d3a35d] text-[#d3a35d]" />
              {openTasks.reduce((sum, task) => sum + task.points, 0)} pts open
            </p>
          </div>
        </div>
      </Card>

      {openTasks.length === 0 ? (
        <Card className="p-6">
          <EmptyState
            title="Nothing waiting in this area"
            description="Completed tasks collect under Completed so you can revisit them. Pick a suggested task to add something new."
            action={
              room && pickable.length > 0 ? (
                <Button
                  type="button"
                  size="sm"
                  onClick={() => setPickerOpen(true)}
                >
                  <Plus className="h-3.5 w-3.5" />
                  Pick from the list
                </Button>
              ) : undefined
            }
          />
        </Card>
      ) : (
        <div className="space-y-4">
          {groups.map((group) => (
            <div key={group.key}>
              <div className="mb-1.5 flex items-baseline justify-between gap-2 px-1">
                <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted">
                  {group.label}
                </p>
                <p className="text-[10.5px] text-muted">{group.hint}</p>
              </div>
              <div className="space-y-2.5">
                {group.tasks.map((task) => (
                  <RoomTaskCard
                    key={task.id}
                    task={task}
                    allTasks={householdTasks}
                    household={household}
                    currentMember={currentMember}
                    members={members}
                    sharedDeviceMode={sharedDeviceMode}
                    returnTo={returnTo}
                    onEdit={() => {
                      setEditing(task);
                      setModalOpen(true);
                    }}
                  />
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      {doneTasks.length > 0 && (
        <div className="pt-2">
          <button
            type="button"
            onClick={() => setShowCompleted((value) => !value)}
            className="inline-flex min-h-11 items-center text-[12px] font-semibold text-teal hover:text-deep sm:min-h-8"
          >
            {showCompleted
              ? `Hide completed (${doneTasks.length})`
              : `Show completed (${doneTasks.length})`}
          </button>
          {showCompleted && (
            <div className="mt-3 space-y-2">
              {doneTasks.map((task) => (
                <RoomTaskCard
                  key={task.id}
                  task={task}
                  allTasks={householdTasks}
                  household={household}
                  currentMember={currentMember}
                  members={members}
                  sharedDeviceMode={sharedDeviceMode}
                  returnTo={returnTo}
                  onEdit={() => {
                    setEditing(task);
                    setModalOpen(true);
                  }}
                />
              ))}
            </div>
          )}
        </div>
      )}

      <Modal
        open={pickerOpen}
        onClose={() => setPickerOpen(false)}
        title={`Pick tasks for ${room?.name ?? "this area"}`}
      >
        <div className="space-y-3">
          <p className="text-[11.5px] leading-5 text-muted">
            Ready-made tasks for this area, with a suggested rhythm, effort and
            duration. Add the ones that fit — you can rename or tweak any of them
            later.
          </p>

          {pickerMessage && (
            <p className="rounded-xl bg-[#e7f0ef] px-3 py-2 text-[11px] text-[#3f6668]">
              {pickerMessage}
            </p>
          )}

          {pickable.length === 0 ? (
            <p className="rounded-xl bg-wash px-3 py-2.5 text-[11px] text-muted">
              Every suggested task for this area is already in the house.
            </p>
          ) : (
            <ul className="max-h-[55vh] space-y-2 overflow-y-auto pr-1">
              {pickable.map((item) => {
                const busy = pickerRunning && pickerPending === item.title;
                return (
                  <li
                    key={item.title}
                    className="flex items-start gap-3 rounded-xl border border-line bg-paper px-3 py-2.5"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="text-[12px] font-semibold leading-4 text-deep">
                        {item.title}
                      </p>
                      <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[10.5px] text-muted">
                        <span className="inline-flex items-center gap-0.5">
                          <Clock className="h-2.5 w-2.5" />
                          {item.durationMinutes}m
                        </span>
                        <span className="inline-flex items-center gap-0.5">
                          <Star className="h-2.5 w-2.5 fill-[#d3a35d] text-[#d3a35d]" />
                          {item.points}
                        </span>
                        <span>{frequencyLabel(item.interval, item.unit)}</span>
                      </p>
                    </div>
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      className="shrink-0 px-3"
                      disabled={busy}
                      onClick={() => addSuggestion(item.title)}
                    >
                      {busy ? (
                        <Loader2 className="h-3 w-3 animate-spin" />
                      ) : (
                        <Plus className="h-3 w-3" />
                      )}
                      Add
                    </Button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </Modal>

      {room && areaModalOpen && (
        <AreaEditModal
          key={room.id}
          room={room}
          onClose={() => setAreaModalOpen(false)}
          onSaved={(message) => {
            if (message) {
              setNotice(message);
              window.setTimeout(() => setNotice(null), 2800);
            }
          }}
        />
      )}

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? "Edit task" : `Add task to ${room?.name ?? "Whole house"}`}
      >
        <TaskForm
          task={editing}
          members={members}
          rooms={rooms}
          currentMember={currentMember}
          defaultRoomId={room?.id}
          dependencyOptions={householdTasks}
          onDone={(message) => {
            setModalOpen(false);
            if (message) {
              setNotice(message);
              window.setTimeout(() => setNotice(null), 2800);
            }
          }}
        />
      </Modal>

      {allowCreate && !modalOpen && (
        <button
          type="button"
          onClick={() => {
            setEditing(undefined);
            setModalOpen(true);
          }}
          className="fixed bottom-[calc(6rem+env(safe-area-inset-bottom))] right-5 z-20 flex h-14 w-14 items-center justify-center rounded-full bg-teal text-white shadow-[0_18px_40px_-14px_rgba(48,75,80,0.65)] transition-transform active:scale-95 sm:bottom-8"
          aria-label="Add a task"
          title="Add a task"
        >
          <Plus className="h-6 w-6" />
        </button>
      )}
    </div>
  );
}
