"use client";

import { useDeferredValue, useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import dynamic from "next/dynamic";
import {
  CalendarDays,
  Check,
  Circle,
  Loader2,
  MapPin,
  Plus,
  Repeat,
  Search,
  SlidersHorizontal,
  Star,
  UserRound,
  X,
} from "lucide-react";
import { completeTaskAction } from "@/app/actions/tasks";
import { Modal } from "@/components/modal";

// The task form is a large component only needed once a modal opens.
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
  Avatar,
  AvatarStack,
  Badge,
  Button,
  EmptyState,
  PointsPill,
  SectionTitle,
  attentionTone,
  inputClass,
} from "@/components/ui";
import { CATEGORY_META, STATUS_META } from "@/lib/constants";
import {
  canCompleteTask,
  canCreateTask,
  canEditTask,
} from "@/lib/permissions";
import type { Household, HouseholdMember, Room, Task } from "@/lib/types";
import {
  blockingDependencyTasks,
  cn,
  daysBetween,
  dueMeta,
  expectedDueDateKey,
  fixedDayCommitmentLabel,
  fixedDayStatusLabel,
  firstName,
  formatPoints,
  isCompletedThisWeek,
  sortByHeat,
  taskDependencyTasks,
  taskFrequencyLabel,
  taskHeat,
  todayKey,
} from "@/lib/utils";

function TaskRow({
  task,
  allTasks,
  currentMember,
  household,
  members,
  onOpen,
  onError,
}: {
  task: Task;
  allTasks: Task[];
  currentMember: HouseholdMember;
  household: Household;
  members: HouseholdMember[];
  onOpen: () => void;
  onError: (message: string) => void;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [optimisticDone, setOptimisticDone] = useState(false);
  const blockingDependencies = blockingDependencyTasks(task, allTasks);
  const dependencyTasks = taskDependencyTasks(task, allTasks);
  const canComplete =
    canCompleteTask(currentMember, household, task) &&
    blockingDependencies.length === 0;
  const due = dueMeta(task);
  const category = CATEGORY_META[task.category];
  const heat = taskHeat(task);
  const heatTone = attentionTone(heat.score);
  const fixedCommitment = fixedDayCommitmentLabel(task);
  const fixedStatus = fixedDayStatusLabel(task);
  const completedBy = task.completed_by
    ? members.find((member) => member.id === task.completed_by)
    : undefined;
  const isDone = task.status === "done" || optimisticDone;
  const showHeat = !isDone && heat.score >= 25;

  const markDone = () => {
    setOptimisticDone(true);
    startTransition(async () => {
      // Credit the member who actually completed the job, not the assignee.
      const result = await completeTaskAction(task.id, currentMember.id);
      if (result?.error) {
        setOptimisticDone(false);
        onError(result.error);
      } else {
        router.refresh();
      }
    });
  };

  return (
    <article
      className={cn(
        "group flex items-center gap-3 rounded-2xl border border-line bg-paper px-3 py-3 transition-all hover:border-seaglass hover:shadow-soft",
        isDone && "bg-wash/70",
      )}
    >
      <button
        type="button"
        onClick={markDone}
        disabled={!canComplete || pending || isDone}
        aria-label={
          isDone
            ? "Task completed"
            : canComplete
              ? `Mark ${task.title} done`
              : "You cannot complete this task"
        }
        className={cn(
          "flex h-9 w-9 shrink-0 items-center justify-center rounded-full border transition-all",
          isDone
            ? "border-teal bg-teal text-white"
            : canComplete
              ? "border-seaglass bg-wash text-transparent hover:border-teal hover:bg-[#e5efee] hover:text-teal"
              : "cursor-not-allowed border-line bg-wash text-transparent",
        )}
      >
        {pending ? (
          <Loader2 className="h-4 w-4 animate-spin text-teal" />
        ) : (
          <Check className="h-4 w-4" strokeWidth={2.6} />
        )}
      </button>

      <button
        type="button"
        onClick={onOpen}
        className="flex min-w-0 flex-1 items-center gap-3 text-left"
      >
        <span
          className={cn(
            "hidden h-10 w-10 shrink-0 items-center justify-center rounded-xl text-lg sm:flex",
            category.tint,
          )}
          aria-hidden="true"
        >
          {category.emoji}
        </span>

        <span className="min-w-0 flex-1">
          <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span
              className={cn(
                "truncate text-[13.5px] font-semibold text-deep",
                isDone && "text-muted line-through decoration-seaglass",
              )}
            >
              {task.title}
            </span>
            {task.status === "in_progress" && !isDone && (
              <Badge className={STATUS_META.in_progress.badge}>In progress</Badge>
            )}
          </span>

          <span className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[10.5px] text-muted">
            <span className="inline-flex items-center gap-1">
              <span aria-hidden="true">{category.emoji}</span>
              {category.label}
            </span>
            {task.room && (
              <>
                <span className="h-0.5 w-0.5 rounded-full bg-seaglass" />
                <span className="inline-flex items-center gap-1">
                  <MapPin className="h-3 w-3" />
                  {task.room.emoji} {task.room.name}
                </span>
              </>
            )}
            {task.frequency_interval && task.frequency_unit && (
              <>
                <span className="h-0.5 w-0.5 rounded-full bg-seaglass" />
                <span className="inline-flex items-center gap-1">
                  <Repeat className="h-3 w-3" />
                  {taskFrequencyLabel(task)}
                </span>
              </>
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
                    blockingDependencies.length > 0 ? "text-clay" : "text-muted",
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
            <span
              className={cn(
                due.tone === "overdue" && "font-semibold text-clay",
                due.tone === "today" && "font-semibold text-deep",
              )}
            >
              {due.label}
            </span>
            {!isDone && heat.score >= 40 && (
              <>
                <span className="h-0.5 w-0.5 rounded-full bg-seaglass" />
                <span className={cn("font-semibold", heatTone.text)}>
                  {heat.label}
                </span>
                <span className="h-0.5 w-0.5 rounded-full bg-seaglass" />
                <span className={heatTone.text}>{heat.lastDoneLabel}</span>
              </>
            )}
            {task.assignees.length === 0 && (
              <>
                <span className="h-0.5 w-0.5 rounded-full bg-seaglass" />
                <span className="inline-flex items-center gap-1 text-clay">
                  <UserRound className="h-3 w-3" />
                  Unassigned
                </span>
              </>
            )}
            {isDone && completedBy && (
              <>
                <span className="h-0.5 w-0.5 rounded-full bg-seaglass" />
                <span>
                  {completedBy.id === currentMember.id
                    ? "Done by you"
                    : `Done by ${firstName(completedBy.display_name)}`}
                </span>
              </>
            )}
          </span>
          {showHeat && (
            <AttentionBar
              score={heat.score}
              className="mt-2.5 w-full"
              label={`${task.title} due progress`}
            />
          )}
        </span>
      </button>

      <div className="flex shrink-0 items-center gap-2.5">
        <div className="hidden sm:block">
          {task.assignees.length > 0 ? (
            <AvatarStack members={task.assignees} size="xs" max={3} />
          ) : (
            <span className="flex h-7 w-7 items-center justify-center rounded-full border border-dashed border-seaglass text-muted">
              <UserRound className="h-3.5 w-3.5" />
            </span>
          )}
        </div>
        <PointsPill points={task.points} />
      </div>
    </article>
  );
}

export function TaskWorkspace({
  view,
  tasks,
  members,
  rooms,
  currentMember,
  household,
  userId,
}: {
  view: "mine" | "household";
  tasks: Task[];
  members: HouseholdMember[];
  rooms: Room[];
  currentMember: HouseholdMember;
  household: Household;
  userId: string;
}) {
  const [search, setSearch] = useState("");
  const deferredSearch = useDeferredValue(search);
  const [memberFilter, setMemberFilter] = useState("all");
  const [roomFilter, setRoomFilter] = useState("all");
  const [showDone, setShowDone] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const selectedTask = tasks.find((task) => task.id === selectedTaskId);
  const canCreate = canCreateTask(currentMember, household);

  const visible = useMemo(() => {
    const query = deferredSearch.trim().toLowerCase();
    return tasks.filter((task) => {
      if (view === "mine") {
        if (!task.assignees.some((member) => member.id === currentMember.id)) {
          return false;
        }
      }
      if (memberFilter === "unassigned" && task.assignees.length > 0) {
        return false;
      }
      if (
        memberFilter !== "all" &&
        memberFilter !== "unassigned" &&
        !task.assignees.some((member) => member.id === memberFilter)
      ) {
        return false;
      }
      if (roomFilter === "none" && task.room_id) return false;
      if (
        roomFilter !== "all" &&
        roomFilter !== "none" &&
        task.room_id !== roomFilter
      ) {
        return false;
      }
      if (!query) return true;
      return [
        task.title,
        task.notes ?? "",
        CATEGORY_META[task.category].label,
        task.room?.name ?? "",
        taskFrequencyLabel(task),
        ...task.assignees.map((member) => member.display_name),
      ]
        .join(" ")
        .toLowerCase()
        .includes(query);
    });
  }, [tasks, view, currentMember.id, memberFilter, roomFilter, deferredSearch]);

  const openTasks = visible.filter((task) => task.status !== "done");
  const doneTasks = visible.filter((task) => task.status === "done");
  const openPoints = openTasks.reduce((sum, task) => sum + task.points, 0);

  const groups = (() => {
    const today = todayKey();
    const todayTasks: Task[] = [];
    const upcoming: Task[] = [];
    const anytime: Task[] = [];
    for (const task of openTasks) {
      const effectiveDue = expectedDueDateKey(task) ?? task.due_date;
      if (!effectiveDue) {
        anytime.push(task);
        continue;
      }
      const diff = daysBetween(today, effectiveDue);
      if (diff <= 0) todayTasks.push(task);
      else upcoming.push(task);
    }
    return [
      { label: "Today & overdue", tasks: sortByHeat(todayTasks) },
      { label: "Coming up", tasks: sortByHeat(upcoming) },
      { label: "Anytime", tasks: sortByHeat(anytime) },
    ].filter((group) => group.tasks.length > 0);
  })();

  const recentDone = doneTasks.filter((task) =>
    isCompletedThisWeek(task),
  ).length;

  const resetFilters = () => {
    setSearch("");
    setMemberFilter("all");
    setRoomFilter("all");
  };

  const openCreate = () => {
    setError(null);
    setCreateOpen(true);
  };

  const filtersActive =
    Boolean(search) || memberFilter !== "all" || roomFilter !== "all";

  return (
    <div>
      <div className="mb-5 flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
        <div className="relative w-full xl:max-w-xs">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
          <input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search the house…"
            className={cn(inputClass, "pl-10 pr-12")}
            aria-label="Search tasks"
          />
          {search && (
            <button
              type="button"
              onClick={() => setSearch("")}
              className="absolute right-0.5 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-xl text-muted hover:bg-mist hover:text-deep"
              aria-label="Clear search"
            >
              <X className="h-3 w-3" />
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {view === "household" && (
            <div className="flex min-w-0 items-center gap-1.5 overflow-x-auto scrollbar-none rounded-xl border border-line bg-paper p-1">
              <button
                type="button"
                onClick={() => setMemberFilter("all")}
                className={cn(
                  "inline-flex min-h-11 shrink-0 items-center rounded-lg px-3 text-[11.5px] font-semibold transition-colors sm:min-h-8",
                  memberFilter === "all"
                    ? "bg-deep text-white"
                    : "text-muted hover:bg-mist hover:text-deep",
                )}
              >
                Everyone
              </button>
              {members.map((member) => (
                <button
                  key={member.id}
                  type="button"
                  onClick={() => setMemberFilter(member.id)}
                  className={cn(
                    "flex min-h-11 shrink-0 items-center gap-1.5 rounded-lg py-1 pl-1.5 pr-3 text-[11.5px] font-medium transition-colors sm:min-h-8",
                    memberFilter === member.id
                      ? "bg-deep text-white"
                      : "text-muted hover:bg-mist hover:text-deep",
                  )}
                >
                  <Avatar member={member} size="xs" />
                  {firstName(member.display_name)}
                </button>
              ))}
              <button
                type="button"
                onClick={() => setMemberFilter("unassigned")}
                className={cn(
                  "inline-flex min-h-11 shrink-0 items-center rounded-lg px-3 text-[11.5px] font-semibold transition-colors sm:min-h-8",
                  memberFilter === "unassigned"
                    ? "bg-deep text-white"
                    : "text-muted hover:bg-mist hover:text-deep",
                )}
              >
                Unassigned
              </button>
            </div>
          )}

          {rooms.length > 0 && (
            <select
              value={roomFilter}
              onChange={(event) => setRoomFilter(event.target.value)}
              className="h-11 rounded-xl border border-line bg-paper px-3 text-[11.5px] font-medium text-deep transition-colors hover:border-seaglass focus:border-teal focus:outline-none"
              aria-label="Filter by area"
            >
              <option value="all">All areas</option>
              {rooms.map((room) => (
                <option key={room.id} value={room.id}>
                  {room.emoji} {room.name}
                </option>
              ))}
              <option value="none">No area</option>
            </select>
          )}

          <button
            type="button"
            onClick={() => setShowDone((value) => !value)}
            className={cn(
              "inline-flex h-11 items-center gap-2 rounded-xl border px-3 text-[11.5px] font-semibold transition-all",
              showDone
                ? "border-deep bg-deep text-white"
                : "border-line bg-paper text-muted hover:border-seaglass hover:text-deep",
            )}
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            Done {recentDone > 0 && `(${recentDone})`}
          </button>

          {canCreate && (
            <Button size="md" onClick={openCreate}>
              <Plus className="h-4 w-4" />
              New task
            </Button>
          )}
        </div>
      </div>

      <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
        <p className="text-[11px] font-medium text-muted">
          {openTasks.length} open {openTasks.length === 1 ? "task" : "tasks"}
          {openPoints > 0 && (
            <>
              <span className="mx-1.5 text-seaglass">·</span>
              {formatPoints(openPoints)} points in play
            </>
          )}
        </p>
        <p className="text-[11px] text-muted">
          {view === "mine"
            ? "Sorted by how much attention each job needs."
            : "Everything the household can see, most attention first."}
        </p>
      </div>

      {error && (
        <div
          role="alert"
          className="mb-4 flex items-center justify-between gap-3 rounded-xl bg-[#f7eae5] px-4 py-2 text-[12.5px] text-[#98543f]"
        >
          <span>{error}</span>
          <button
            type="button"
            onClick={() => setError(null)}
            aria-label="Dismiss error"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg hover:bg-black/5"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {groups.length === 0 && !showDone && (
        <EmptyState
          icon={<Circle className="h-6 w-6" />}
          title={
            filtersActive
              ? "Nothing matches that"
              : view === "mine"
                ? "Your plate is clear"
                : "Everything is on track"
          }
          description={
            filtersActive
              ? "Try clearing the filters to see everything again."
              : view === "mine"
                ? "Nothing is assigned to you right now. Enjoy the breathing room, or add something for later."
                : "No open tasks. Add one when the house needs it."
          }
          action={
            filtersActive ? (
              <Button variant="secondary" onClick={resetFilters}>
                Clear filters
              </Button>
            ) : canCreate ? (
              <Button onClick={openCreate}>
                <Plus className="h-4 w-4" />
                Add a task
              </Button>
            ) : undefined
          }
        />
      )}

      <div className="space-y-7">
        {groups.map((group, index) => (
          <section key={group.label}>
            <SectionTitle
              action={
                <span className="text-[10px] text-muted">
                  {group.tasks.reduce((sum, task) => sum + task.points, 0)} pts
                </span>
              }
            >
              {group.label}
            </SectionTitle>
            <div className="space-y-2">
              {group.tasks.map((task) => (
                <TaskRow
                  key={task.id}
                  task={task}
                  allTasks={tasks}
                  currentMember={currentMember}
                  household={household}
                  members={members}
                  onOpen={() => {
                    setError(null);
                    setSelectedTaskId(task.id);
                  }}
                  onError={setError}
                />
              ))}
            </div>
            {index === 0 && view === "mine" && (
              <div className="mt-3 flex items-center gap-2 rounded-xl bg-wash px-3.5 py-2.5 text-[10px] text-muted">
                <Star className="h-3 w-3 fill-[#d3a35d] text-[#d3a35d]" />
                Priority is worked out from the last time each job was done, not
                typed in. Warmer jobs rise to the top.
              </div>
            )}
          </section>
        ))}

        {showDone && doneTasks.length > 0 && (
          <section>
            <SectionTitle
              action={
                <span className="text-[10px] text-muted">
                  {doneTasks.length} completed
                </span>
              }
            >
              Done
            </SectionTitle>
            <div className="space-y-2 opacity-80">
              {doneTasks.map((task) => (
                <TaskRow
                  key={task.id}
                  task={task}
                  allTasks={tasks}
                  currentMember={currentMember}
                  household={household}
                  members={members}
                  onOpen={() => setSelectedTaskId(task.id)}
                  onError={setError}
                />
              ))}
            </div>
          </section>
        )}

        {showDone && doneTasks.length === 0 && groups.length > 0 && (
          <p className="rounded-xl bg-wash px-4 py-3 text-[11px] text-muted">
            Nothing completed yet in this view.
          </p>
        )}
      </div>

      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Add something to the house"
        description="Give it an area, a rhythm and the people who should see it."
        size="lg"
      >
        <TaskForm
          members={members}
          rooms={rooms}
          currentMember={currentMember}
          dependencyOptions={tasks}
          onDone={() => setCreateOpen(false)}
        />
      </Modal>

      <Modal
        open={Boolean(selectedTask)}
        onClose={() => setSelectedTaskId(null)}
        title={selectedTask?.title ?? "Task details"}
        description={
          selectedTask
            ? `${CATEGORY_META[selectedTask.category].label} · ${selectedTask.points} points`
            : undefined
        }
        size="lg"
      >
        {selectedTask && (
          <TaskForm
            task={selectedTask}
            members={members}
            rooms={rooms}
            currentMember={currentMember}
            dependencyOptions={tasks}
            canEdit={canEditTask(
              currentMember,
              household,
              selectedTask,
              userId,
            )}
            onDone={() => setSelectedTaskId(null)}
          />
        )}
      </Modal>
    </div>
  );
}
