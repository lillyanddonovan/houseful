"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  Check,
  Clock,
  Loader2,
  Pencil,
  Plus,
  Repeat,
  Star,
} from "lucide-react";
import { completeTaskAction } from "@/app/actions/tasks";
import { Modal } from "@/components/modal";
import { TaskForm } from "@/components/task-form";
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
  isAdult,
} from "@/lib/permissions";
import type { Household, HouseholdMember, Room, Task } from "@/lib/types";
import {
  cn,
  effectiveDuration,
  formatMinutes,
  attentionLabel,
  roomHeat,
  sortByHeat,
  taskFrequencyLabel,
  taskHeat,
} from "@/lib/utils";

function completionTarget(task: Task, currentMember: HouseholdMember) {
  if (task.assignees.some((member) => member.id === currentMember.id)) {
    return currentMember.id;
  }
  if (
    isAdult(currentMember) &&
    task.assignees.length === 1 &&
    task.assignees[0].role === "child"
  ) {
    return task.assignees[0].id;
  }
  return currentMember.id;
}

function RoomTaskCard({
  task,
  household,
  currentMember,
  onEdit,
}: {
  task: Task;
  household: Household;
  currentMember: HouseholdMember;
  onEdit: () => void;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  const isDone = task.status === "done";
  const heat = taskHeat(task);
  const tone = attentionTone(heat.score);
  const canComplete = canCompleteTask(currentMember, household, task);
  const canEdit = canEditTask(currentMember, household, task, currentMember.user_id ?? "");

  const complete = () => {
    setError(null);
    startTransition(async () => {
      const result = await completeTaskAction(
        task.id,
        completionTarget(task, currentMember),
      );
      if (result?.error) setError(result.error);
      else router.refresh();
    });
  };

  return (
    <Card className={cn("p-4", isDone && "opacity-75")}>
      <div className="flex items-start gap-3">
        <button
          type="button"
          onClick={complete}
          disabled={pending || isDone || !canComplete}
          aria-label={isDone ? `${task.title} completed` : `Complete ${task.title}`}
          className={cn(
            "mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full border-2 transition-colors",
            isDone
              ? "border-teal bg-teal text-white"
              : canComplete
                ? "border-seaglass bg-paper text-transparent hover:border-teal hover:text-teal"
                : "cursor-not-allowed border-line bg-wash text-transparent",
          )}
        >
          {pending ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin text-teal" />
          ) : (
            <Check className="h-3.5 w-3.5" strokeWidth={2.8} />
          )}
        </button>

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
                {task.frequency_interval && task.frequency_unit && (
                  <>
                    <span className="h-0.5 w-0.5 rounded-full bg-seaglass" />
                    <span className="inline-flex items-center gap-1">
                      <Repeat className="h-3 w-3" />
                      {taskFrequencyLabel(task)}
                    </span>
                  </>
                )}
                <span className="h-0.5 w-0.5 rounded-full bg-seaglass" />
                <span className="inline-flex items-center gap-1">
                  <Clock className="h-3 w-3" />
                  {formatMinutes(effectiveDuration(task))}
                </span>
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
                  className="flex h-8 w-8 items-center justify-center rounded-xl text-muted transition-colors hover:bg-wash hover:text-deep"
                  aria-label={`Edit ${task.title}`}
                >
                  <Pencil className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>

          {!isDone && (
            <div className="mt-3 flex items-center gap-2.5">
              <AttentionBar score={heat.score} className="flex-1" />
              <span className={cn("shrink-0 text-[10px] font-semibold", tone.text)}>
                {attentionLabel(heat.score)}
              </span>
            </div>
          )}

          {error && (
            <p className="mt-2 text-[11px] text-clay" role="alert">
              {error}
            </p>
          )}
        </div>
      </div>
    </Card>
  );
}

export function RoomDetailView({
  room,
  tasks,
  rooms,
  members,
  household,
  currentMember,
}: {
  room: Room | null;
  tasks: Task[];
  rooms: Room[];
  members: HouseholdMember[];
  household: Household;
  currentMember: HouseholdMember;
}) {
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Task | undefined>(undefined);
  const [showCompleted, setShowCompleted] = useState(false);

  const openTasks = sortByHeat(tasks.filter((task) => task.status !== "done"));
  const doneTasks = tasks.filter((task) => task.status === "done");
  const heat = roomHeat(tasks);
  const allowCreate = canCreateTask(currentMember, household);

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <ButtonLink href="/app" variant="ghost" size="sm">
            <ArrowLeft className="h-4 w-4" />
            Rooms
          </ButtonLink>
        </div>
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

      <Card className="p-5">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-wash text-2xl">
              {room?.emoji ?? "🏠"}
            </span>
            <div>
              <h1 className="font-display text-2xl font-medium tracking-[-0.03em] text-deep">
                {room?.name ?? "Whole house"}
              </h1>
              <p className="text-[11.5px] text-muted">
                {openTasks.length} open {openTasks.length === 1 ? "task" : "tasks"}
                {doneTasks.length > 0 && ` · ${doneTasks.length} done`}
              </p>
            </div>
          </div>
          <div className="w-full sm:w-48">
            <AttentionBar score={heat.score} className="w-full" />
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
            title="Nothing waiting in this room"
            description="All tasks here are done. Add a new task or check back as rhythms warm up."
          />
        </Card>
      ) : (
        <div className="space-y-2.5">
          {openTasks.map((task) => (
            <RoomTaskCard
              key={task.id}
              task={task}
              household={household}
              currentMember={currentMember}
              onEdit={() => {
                setEditing(task);
                setModalOpen(true);
              }}
            />
          ))}
        </div>
      )}

      {doneTasks.length > 0 && (
        <div className="pt-2">
          <button
            type="button"
            onClick={() => setShowCompleted((value) => !value)}
            className="text-[11.5px] font-semibold text-teal hover:text-deep"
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
                  household={household}
                  currentMember={currentMember}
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
          onDone={() => setModalOpen(false)}
        />
      </Modal>
    </div>
  );
}
