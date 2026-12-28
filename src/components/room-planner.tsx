"use client";

import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Clock,
  Copy,
  Layers,
  Loader2,
  Pencil,
  Plus,
  RefreshCw,
  Sparkles,
  Star,
  Trash2,
} from "lucide-react";
import {
  addSuggestedTaskAction,
  deleteRoomAction,
} from "@/app/actions/rooms";
import { AreaEditModal } from "@/components/area-edit-modal";
import { AppEmoji } from "@/components/app-emoji";
import {
  AttentionBar,
  Avatar,
  Button,
  ButtonLink,
  Card,
  EmptyState,
  ProgressBar,
  attentionTone,
} from "@/components/ui";
import { canCreateTask, isAdmin } from "@/lib/permissions";
import { STAGE_META, suggestionForRoomName } from "@/lib/room-catalog";
import type { RoomTaskSuggestion } from "@/lib/room-catalog";
import type {
  ActionState,
  Household,
  HouseholdMember,
  Room,
  Task,
} from "@/lib/types";
import {
  assignedWorkload,
  cn,
  effectiveDuration,
  formatDate,
  formatMinutes,
  formatPoints,
  frequencyLabel,
  nextReviewDate,
  roomHeat,
  routineReviewDue,
  sortByHeat,
  taskHeat,
} from "@/lib/utils";

type Message = { tone: "error" | "success"; text: string } | null;

function RoomCard({
  room,
  tasks,
  suggestions,
  admin,
  canAdd,
  pendingKey,
  onAddSuggestion,
  onEdit,
  duplicateHref,
  onDelete,
}: {
  room: Room;
  tasks: Task[];
  suggestions: RoomTaskSuggestion[];
  admin: boolean;
  canAdd: boolean;
  pendingKey: string | null;
  onAddSuggestion: (suggestion: RoomTaskSuggestion) => void;
  onEdit: () => void;
  duplicateHref: string;
  onDelete: () => void;
}) {
  const [showMore, setShowMore] = useState(false);
  const open = tasks.filter((task) => task.status !== "done");
  const heat = roomHeat(open);
  const heatTone = attentionTone(heat.score);
  const ranked = sortByHeat(open);
  const top = ranked.slice(0, 3);
  const remaining = Math.max(0, open.length - top.length);
  const stages = ([2, 3] as const)
    .map((stage) => ({
      stage,
      items: suggestions.filter((suggestion) => suggestion.stage === stage),
    }))
    .filter((group) => group.items.length > 0);

  return (
    <Card className="group flex flex-col p-4">
      <div className="flex items-start justify-between gap-3">
        <Link
          href={`/app/areas/${room.id}`}
          className="flex min-w-0 items-center gap-2.5 rounded-xl text-left transition-colors hover:text-teal"
        >
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-wash text-xl">
            <AppEmoji
              emoji={room.emoji}
              fallback={room.name.trim().charAt(0).toUpperCase()}
            />
          </span>
          <div className="min-w-0">
            <p className="truncate text-[13.5px] font-semibold text-deep">
              {room.name}
            </p>
            <p className="text-[11px] text-muted">
              {open.length} open {open.length === 1 ? "task" : "tasks"}
              {open.length > 0 && ` · ${open.reduce((sum, task) => sum + task.points, 0)} pts`}
            </p>
            <span className="sr-only">Open area</span>
          </div>
        </Link>
        <div className="flex shrink-0 items-center gap-2">
          <span className="inline-flex w-14 items-center" title={`Priority score: ${heat.score}/100`}>
            <AttentionBar
              score={heat.score}
              className="w-full"
              label={`${room.name} status`}
            />
          </span>
          {admin && (
            <>
              <button
                type="button"
                onClick={onEdit}
                className="hover-reveal tap-target flex h-9 w-9 items-center justify-center rounded-lg text-muted transition-opacity hover:bg-mist hover:text-deep"
                aria-label={`Rename or edit ${room.name}`}
                title="Rename or edit area"
              >
                <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
              <Link
                href={duplicateHref}
                className="tap-target flex h-9 w-9 items-center justify-center rounded-lg text-muted transition-colors hover:bg-mist hover:text-deep"
                aria-label={`Duplicate ${room.name}`}
                title="Duplicate area in the setup guide"
              >
                <Copy className="h-3.5 w-3.5" />
              </Link>
              <button
                type="button"
                onClick={onDelete}
                disabled={pendingKey === `delete-${room.id}`}
                className="tap-target flex h-9 w-9 items-center justify-center rounded-lg text-muted transition-colors hover:bg-[#f5eae6] hover:text-clay disabled:opacity-50"
                aria-label={`Remove ${room.name}`}
              >
                {pendingKey === `delete-${room.id}` ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Trash2 className="h-3.5 w-3.5" />
                )}
              </button>
            </>
          )}
        </div>
      </div>

      <div className="mt-3">
        <ProgressBar
          value={heat.score}
          className="h-1.5"
          barClassName={heatTone.bar}
          label={`${room.name} attention`}
        />
        <div className="mt-1 flex items-center justify-between gap-2 text-[10.5px] text-muted">
          <span className="truncate">
            {heat.hottest ? `${heat.label}: ${heat.hottest.title}` : heat.label}
          </span>
          <span>{heat.score}/100</span>
        </div>
      </div>

      <div className="mt-3 flex-1 space-y-1.5">
        {top.length === 0 ? (
          <p className="rounded-xl bg-[#e7f0ef] px-3 py-2 text-[10.5px] text-[#3f6668]">
            Nothing waiting in this area.
          </p>
        ) : (
          top.map((task) => {
            const taskScore = taskHeat(task).score;
            const taskTone = attentionTone(taskScore);
            return (
              <Link
                key={task.id}
                href={`/app/areas/${room.id}`}
                className="flex items-center gap-2 rounded-xl bg-wash/70 px-2.5 py-1.5 transition-colors hover:bg-wash"
              >
                <span
                  className={cn("h-1.5 w-1.5 shrink-0 rounded-full", taskTone.bar)}
                />
                <span className="min-w-0 flex-1 truncate text-[10.5px] text-deep">
                  {task.title}
                </span>
                <span className="inline-flex w-10 shrink-0 items-center">
                  <AttentionBar
                    score={taskScore}
                    className="w-full"
                    label={`${task.title} attention`}
                  />
                </span>
              </Link>
            );
          })
        )}
        {remaining > 0 && (
          <p className="pl-1 text-[10.5px] text-muted">
            + {remaining} more in this area
          </p>
        )}
      </div>

      <Link
        href={`/app/areas/${room.id}`}
        className="mt-2 inline-flex min-h-11 items-center gap-1 text-[11.5px] font-semibold text-teal hover:underline sm:min-h-9"
      >
        Open {room.name} tasks
        <ChevronRight className="h-3 w-3" aria-hidden="true" />
      </Link>

      {canAdd && (
      <div className="mt-3 border-t border-line pt-3">
        {suggestions.length === 0 ? (
          <p className="text-[10px] text-muted">
            Every suggested task for this area is already in the house.
          </p>
        ) : (
          <>
            <button
              type="button"
              onClick={() => setShowMore((value) => !value)}
              className="flex w-full items-center justify-between gap-2 text-left"
            >
              <span className="inline-flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.1em] text-teal">
                <Layers className="h-3 w-3" />
                {suggestions.length} more task{suggestions.length === 1 ? "" : "s"} to layer in
              </span>
              {showMore ? (
                <ChevronUp className="h-3.5 w-3.5 text-muted" />
              ) : (
                <ChevronDown className="h-3.5 w-3.5 text-muted" />
              )}
            </button>
            {showMore && (
              <div className="mt-2 space-y-3">
                {stages.map((group) => (
                  <div key={group.stage}>
                    <p className="text-[10.5px] font-semibold uppercase tracking-[0.12em] text-muted">
                      {STAGE_META[group.stage].label}
                    </p>
                    <div className="mt-1 space-y-1.5">
                      {group.items.map((suggestion) => {
                        const key = `add-${room.id}-${suggestion.title}`;
                        return (
                          <div
                            key={suggestion.title}
                            className="flex items-start gap-2 rounded-xl border border-line/80 px-2.5 py-2"
                          >
                            <div className="min-w-0 flex-1">
                              <p className="text-[10.5px] font-medium leading-4 text-deep">
                                {suggestion.title}
                              </p>
                              <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[10.5px] text-muted">
                                <span className="inline-flex items-center gap-0.5">
                                  <Clock className="h-2.5 w-2.5" />
                                  {suggestion.durationMinutes}m
                                </span>
                                <span className="inline-flex items-center gap-0.5">
                                  <Star className="h-2.5 w-2.5 fill-[#d3a35d] text-[#d3a35d]" />
                                  {suggestion.points}
                                </span>
                                <span>
                                  {frequencyLabel(
                                    suggestion.interval,
                                    suggestion.unit,
                                  )}
                                </span>
                              </p>
                            </div>
                            <Button
                              type="button"
                              size="sm"
                              variant="secondary"
                              className="h-7 shrink-0 px-2 text-[10px]"
                              disabled={pendingKey === key}
                              onClick={() => onAddSuggestion(suggestion)}
                            >
                              {pendingKey === key ? (
                                <Loader2 className="h-3 w-3 animate-spin" />
                              ) : (
                                <Plus className="h-3 w-3" />
                              )}
                              Add
                            </Button>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </>
        )}
      </div>
      )}
    </Card>
  );
}

function AssignedWorkloadCard({
  members,
  tasks,
  currentMember,
}: {
  members: HouseholdMember[];
  tasks: Task[];
  currentMember: HouseholdMember;
}) {
  const workloads = useMemo(
    () => assignedWorkload(members, tasks),
    [members, tasks],
  );
  const unassigned = useMemo(() => {
    const open = tasks.filter(
      (task) => task.status !== "done" && task.assignees.length === 0,
    );
    return {
      cards: open.length,
      minutes: open.reduce((sum, task) => sum + effectiveDuration(task), 0),
      points: open.reduce((sum, task) => sum + task.points, 0),
    };
  }, [tasks]);

  return (
    <Card className="p-4 sm:p-5">
      <div className="flex items-start gap-2">
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-mist text-teal">
          <Layers className="h-4 w-4" />
        </span>
        <div>
          <h2 className="font-display text-xl font-medium tracking-[-0.02em] text-deep">
            Who has what
          </h2>
          <p className="mt-0.5 text-[11px] leading-5 text-muted">
            Cards assigned to each person. Open shows what is left; Total
            includes finished cards too. Shared cards split minutes and points
            evenly.
          </p>
        </div>
      </div>

      <ul className="mt-3 grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
        {workloads.map(
          ({
            member,
            cards,
            minutes,
            points,
            totalCards,
            totalMinutes,
            totalPoints,
          }) => {
          const mine = member.id === currentMember.id;
          return (
            <li
              key={member.id}
              className={cn(
                "flex items-center gap-3 rounded-2xl border border-line bg-paper px-3 py-2.5",
                mine && "border-seaglass bg-wash/70",
              )}
            >
              <Avatar member={member} size="sm" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-[12px] font-semibold text-deep">
                  {member.display_name}
                  {mine && (
                    <span className="ml-1 text-[10px] font-medium text-teal">
                      you
                    </span>
                  )}
                </p>
                <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[10.5px] text-muted">
                  <span className="font-semibold uppercase tracking-[0.08em] text-deep">
                    Open
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Layers className="h-3 w-3" aria-hidden="true" />
                    {cards} {cards === 1 ? "card" : "cards"}
                  </span>
                  <span className="h-0.5 w-0.5 rounded-full bg-seaglass" />
                  <span className="inline-flex items-center gap-1">
                    <Clock className="h-3 w-3" aria-hidden="true" />
                    {formatMinutes(Math.round(minutes))}
                  </span>
                  <span className="h-0.5 w-0.5 rounded-full bg-seaglass" />
                  <span className="inline-flex items-center gap-1">
                    <Star
                      className="h-3 w-3 fill-[#d3a35d] text-[#d3a35d]"
                      aria-hidden="true"
                    />
                    {formatPoints(points)} pts
                  </span>
                </p>
                <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[10.5px] text-muted">
                  <span className="font-semibold uppercase tracking-[0.08em] text-deep">
                    Total
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Layers className="h-3 w-3" aria-hidden="true" />
                    {totalCards} {totalCards === 1 ? "card" : "cards"}
                  </span>
                  <span className="h-0.5 w-0.5 rounded-full bg-seaglass" />
                  <span className="inline-flex items-center gap-1">
                    <Clock className="h-3 w-3" aria-hidden="true" />
                    {formatMinutes(Math.round(totalMinutes))}
                  </span>
                  <span className="h-0.5 w-0.5 rounded-full bg-seaglass" />
                  <span className="inline-flex items-center gap-1">
                    <Star
                      className="h-3 w-3 fill-[#d3a35d] text-[#d3a35d]"
                      aria-hidden="true"
                    />
                    {formatPoints(totalPoints)} pts
                  </span>
                </p>
              </div>
            </li>
          );
        })}
      </ul>

      {unassigned.cards > 0 && (
        <p className="mt-3 rounded-xl bg-wash px-3 py-2 text-[10.5px] text-muted">
          Unassigned: {unassigned.cards}{" "}
          {unassigned.cards === 1 ? "card" : "cards"} ·{" "}
          {formatMinutes(Math.round(unassigned.minutes))} ·{" "}
          {formatPoints(unassigned.points)} pts
        </p>
      )}
    </Card>
  );
}

export function RoomPlanner({
  household,
  rooms,
  tasks,
  members,
  currentMember,
}: {
  household: Household;
  rooms: Room[];
  tasks: Task[];
  members: HouseholdMember[];
  currentMember: HouseholdMember;
}) {
  const router = useRouter();
  const admin = isAdmin(currentMember);
  const canAdd = canCreateTask(currentMember, household);
  const [pendingKey, setPendingKey] = useState<string | null>(null);
  const [, startTransition] = useTransition();
  const [message, setMessage] = useState<Message>(null);
  const [editingRoom, setEditingRoom] = useState<Room | null>(null);

  const reviewDue = routineReviewDue(household);
  const reviewDate = nextReviewDate(household);

  const tasksByRoom = useMemo(() => {
    const map = new Map<string, Task[]>();
    for (const room of rooms) map.set(room.id, []);
    for (const task of tasks) {
      if (task.room_id && map.has(task.room_id)) {
        map.get(task.room_id)?.push(task);
      }
    }
    return map;
  }, [rooms, tasks]);

  const suggestionsByRoom = useMemo(() => {
    const map = new Map<string, RoomTaskSuggestion[]>();
    for (const room of rooms) {
      const suggestion = suggestionForRoomName(room.name);
      if (!suggestion) {
        map.set(room.id, []);
        continue;
      }
      const existing = new Set(
        (tasksByRoom.get(room.id) ?? []).map((task) =>
          task.title.trim().toLowerCase(),
        ),
      );
      map.set(
        room.id,
        suggestion.tasks.filter(
          (task) => !existing.has(task.title.trim().toLowerCase()),
        ),
      );
    }
    return map;
  }, [rooms, tasksByRoom]);

  const rankedRooms = useMemo(
    () =>
      [...rooms].sort(
        (a, b) =>
          roomHeat(tasksByRoom.get(b.id) ?? []).score -
            roomHeat(tasksByRoom.get(a.id) ?? []).score ||
          a.sort_order - b.sort_order,
      ),
    [rooms, tasksByRoom],
  );

  const totalOpen = tasks.filter(
    (task) => task.status !== "done" && task.room_id,
  ).length;

  const run = (key: string, action: () => Promise<ActionState>) => {
    if (pendingKey) return;
    setPendingKey(key);
    setMessage(null);
    startTransition(async () => {
      const result = await action();
      setPendingKey(null);
      if (result?.error) {
        setMessage({ tone: "error", text: result.error });
        return;
      }
      if (result?.success) {
        setMessage({ tone: "success", text: result.success });
      }
      router.refresh();
    });
  };

  const startEdit = (room: Room) => {
    setEditingRoom(room);
  };

  const removeRoom = (room: Room) => {
    if (
      !window.confirm(
        `Remove ${room.name}? Its tasks stay in the house but will not belong to an area.`,
      )
    ) {
      return;
    }
    const formData = new FormData();
    formData.set("roomId", room.id);
    run(`delete-${room.id}`, () => deleteRoomAction(null, formData));
  };

  const addSuggestion = (room: Room, suggestion: RoomTaskSuggestion) => {
    const formData = new FormData();
    formData.set("roomId", room.id);
    formData.set("title", suggestion.title);
    formData.set("notes", suggestion.notes ?? "");
    formData.set("category", suggestion.category);
    formData.set("points", String(suggestion.points));
    formData.set("durationMinutes", String(suggestion.durationMinutes));
    formData.set("frequencyInterval", String(suggestion.interval));
    formData.set("frequencyUnit", suggestion.unit);
    run(`add-${room.id}-${suggestion.title}`, () =>
      addSuggestedTaskAction(null, formData),
    );
  };

  return (
    <div className="space-y-5">
      {message && (
        <div
          role="status"
          className={cn(
            "rounded-xl px-4 py-3 text-[11.5px] leading-5",
            message.tone === "error"
              ? "bg-[#f7eae5] text-[#98543f]"
              : "bg-[#e7f0ef] text-[#3f6668]",
          )}
        >
          {message.text}
        </div>
      )}

      {admin && reviewDue && (
        <Card className="border-[#e4d3ae] bg-[#f6f0e3] p-4 sm:p-5">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-paper text-[#7c6744]">
                <RefreshCw className="h-4.5 w-4.5" />
              </span>
              <div>
                <p className="text-[12.5px] font-semibold text-[#7c6744]">
                  Time for a rhythm check.
                </p>
                <p className="mt-1 max-w-2xl text-[11px] leading-5 text-[#7c6744]">
                  Walk the areas room by room, retire what no longer fits,
                  layer in what is missing, and deal any loose cards to the
                  household. Finishing the check clears this reminder.
                </p>
              </div>
            </div>
            <ButtonLink href="/app/setup?review=1" size="sm" variant="secondary">
              <CheckCircle2 className="h-3.5 w-3.5" />
              Start rhythm check
            </ButtonLink>
          </div>
        </Card>
      )}

      <div className="flex flex-col gap-3 rounded-2xl bg-wash/70 px-4 py-3.5 text-[11px] text-muted sm:flex-row sm:items-center sm:justify-between">
        <p>
          <span className="font-semibold text-deep">{rooms.length}</span> areas
          <span className="mx-1.5 text-seaglass">·</span>
          <span className="font-semibold text-deep">{totalOpen}</span> open tasks
          filed by area
          {reviewDate && (
            <>
              <span className="mx-1.5 text-seaglass">·</span>
              next review {formatDate(reviewDate, { dateStyle: "medium" })}
            </>
          )}
        </p>
        {admin ? (
          <ButtonLink href="/app/setup" variant="secondary" size="sm">
            <Plus className="h-3.5 w-3.5" />
            Add an area
          </ButtonLink>
        ) : (
          <span className="text-[10px]">
            Areas are managed by the household admins.
          </span>
        )}
      </div>

      <AssignedWorkloadCard
        members={members}
        tasks={tasks}
        currentMember={currentMember}
      />

      {rooms.length === 0 ? (
        <EmptyState
          icon={<Layers className="h-6 w-6" />}
          title="No areas mapped yet"
          description={
            admin
              ? "Set up areas like Kitchen or Bathroom. Each area’s open tasks and status will appear here."
              : "An admin sets up the household’s areas. Each area’s open tasks and status will appear here once they do."
          }
          action={
            admin ? (
              <ButtonLink href="/app/setup" variant="primary">
                <Sparkles className="h-4 w-4" />
                Set up the areas
              </ButtonLink>
            ) : undefined
          }
        />
      ) : (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {rankedRooms.map((room) => (
            <RoomCard
              key={room.id}
              room={room}
              tasks={tasksByRoom.get(room.id) ?? []}
              suggestions={suggestionsByRoom.get(room.id) ?? []}
              admin={admin}
              canAdd={canAdd}
              pendingKey={pendingKey}
              onAddSuggestion={(suggestion) => addSuggestion(room, suggestion)}
              onEdit={() => startEdit(room)}
              duplicateHref={`/app/setup?duplicate=${room.id}`}
              onDelete={() => removeRoom(room)}
            />
          ))}
        </div>
      )}

      <div className="rounded-2xl bg-mist/60 px-4 py-3.5 text-[11px] leading-5 text-muted">
        <span className="font-semibold text-deep">One rhythm at a time.</span>{" "}
        Start with the tasks already here. Layer in the next stage after a week or
        so, once the first routine feels normal. The heat in each area is worked
        out from when its tasks were last done, so nothing needs a manual priority.
      </div>

      {editingRoom && (
        <AreaEditModal
          key={editingRoom.id}
          room={editingRoom}
          onClose={() => setEditingRoom(null)}
          onSaved={(text) => {
            if (text) setMessage({ tone: "success", text });
          }}
        />
      )}
    </div>
  );
}
