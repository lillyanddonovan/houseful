"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  CheckCircle2,
  ChevronDown,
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
  completeRoutineReviewAction,
  createRoomAction,
  deleteRoomAction,
  duplicateRoomAction,
  updateRoomAction,
} from "@/app/actions/rooms";
import { Modal } from "@/components/modal";
import {
  Button,
  ButtonLink,
  Card,
  EmptyState,
  Field,
  inputClass,
  ProgressBar,
  AttentionBar,
  attentionTone,
} from "@/components/ui";
import { isAdmin } from "@/lib/permissions";
import { ROOM_EMOJIS, STAGE_META, suggestionForRoomName } from "@/lib/room-catalog";
import type { RoomTaskSuggestion } from "@/lib/room-catalog";
import type {
  ActionState,
  Household,
  HouseholdMember,
  Room,
  Task,
} from "@/lib/types";
import {
  cn,
  formatDate,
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
  pendingKey,
  onAddSuggestion,
  onEdit,
  onDuplicate,
  onDelete,
}: {
  room: Room;
  tasks: Task[];
  suggestions: RoomTaskSuggestion[];
  admin: boolean;
  pendingKey: string | null;
  onAddSuggestion: (suggestion: RoomTaskSuggestion) => void;
  onEdit: () => void;
  onDuplicate: () => void;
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
    <Card className="flex flex-col p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-wash text-xl">
            {room.emoji}
          </span>
          <div className="min-w-0">
            <p className="truncate text-[13.5px] font-semibold text-deep">
              {room.name}
            </p>
            <p className="text-[10px] text-muted">
              {open.length} open {open.length === 1 ? "job" : "jobs"}
              {open.length > 0 && ` · ${open.reduce((sum, task) => sum + task.points, 0)} pts`}
            </p>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          <span className="inline-flex w-14 items-center" title={`Needs attention: ${heat.score}/100`}>
            <AttentionBar
              score={heat.score}
              className="w-full"
              label={`${room.name} attention`}
            />
          </span>
          {admin && (
            <>
              <button
                type="button"
                onClick={onEdit}
                className="flex h-7 w-7 items-center justify-center rounded-lg text-muted transition-colors hover:bg-mist hover:text-deep"
                aria-label={`Edit ${room.name}`}
              >
                <Pencil className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={onDuplicate}
                disabled={pendingKey === `duplicate-${room.id}`}
                className="flex h-7 w-7 items-center justify-center rounded-lg text-muted transition-colors hover:bg-mist hover:text-deep disabled:opacity-50"
                aria-label={`Duplicate ${room.name}`}
                title="Duplicate area"
              >
                {pendingKey === `duplicate-${room.id}` ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
              </button>
              <button
                type="button"
                onClick={onDelete}
                disabled={pendingKey === `delete-${room.id}`}
                className="flex h-7 w-7 items-center justify-center rounded-lg text-muted transition-colors hover:bg-[#f5eae6] hover:text-clay disabled:opacity-50"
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
        <div className="mt-1 flex items-center justify-between gap-2 text-[9.5px] text-muted">
          <span className="truncate">
            {heat.tone === "cool"
              ? "All caught up"
              : heat.hottest
                ? `Needs attention: ${heat.hottest.title}`
                : "Starting to need attention"}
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
              <div
                key={task.id}
                className="flex items-center gap-2 rounded-xl bg-wash/70 px-2.5 py-1.5"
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
              </div>
            );
          })
        )}
        {remaining > 0 && (
          <p className="pl-1 text-[9.5px] text-muted">
            + {remaining} more in this area
          </p>
        )}
      </div>

      <div className="mt-3 border-t border-line pt-3">
        {suggestions.length === 0 ? (
          <p className="text-[10px] text-muted">
            Every suggested job for this area is already in the house.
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
                {suggestions.length} more job{suggestions.length === 1 ? "" : "s"} to layer in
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
                    <p className="text-[9px] font-semibold uppercase tracking-[0.12em] text-muted">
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
                              <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[9px] text-muted">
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
    </Card>
  );
}

export function RoomPlanner({
  household,
  rooms,
  tasks,
  currentMember,
}: {
  household: Household;
  rooms: Room[];
  tasks: Task[];
  currentMember: HouseholdMember;
}) {
  const router = useRouter();
  const admin = isAdmin(currentMember);
  const [pendingKey, setPendingKey] = useState<string | null>(null);
  const [, startTransition] = useTransition();
  const [message, setMessage] = useState<Message>(null);
  const [addOpen, setAddOpen] = useState(false);
  const [editingRoom, setEditingRoom] = useState<Room | null>(null);
  const [newRoomName, setNewRoomName] = useState("");
  const [newRoomEmoji, setNewRoomEmoji] = useState("");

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

  const submitRoom = (room?: Room) => {
    if (!newRoomName.trim()) {
      setMessage({ tone: "error", text: "Give the area a name first." });
      return;
    }
    const formData = new FormData();
    formData.set("name", newRoomName);
    formData.set("emoji", newRoomEmoji.trim());
    if (room) formData.set("roomId", room.id);

    run(room ? `update-${room.id}` : "create-room", async () => {
      const result = room
        ? await updateRoomAction(null, formData)
        : await createRoomAction(null, formData);
      if (!result?.error) {
        setNewRoomName("");
        setNewRoomEmoji("");
        setAddOpen(false);
        setEditingRoom(null);
      }
      return result;
    });
  };

  const startEdit = (room: Room) => {
    setEditingRoom(room);
    setNewRoomName(room.name);
    setNewRoomEmoji(room.emoji);
  };

  const duplicateRoom = (room: Room) => {
    const name = window.prompt("Name for the duplicated area", `${room.name} (copy)`);
    if (name === null) return;
    const trimmed = name.trim();
    if (!trimmed) {
      setMessage({ tone: "error", text: "Give the duplicated area a name." });
      return;
    }
    const formData = new FormData();
    formData.set("roomId", room.id);
    formData.set("name", trimmed);
    run(`duplicate-${room.id}`, () => duplicateRoomAction(null, formData));
  };

  const removeRoom = (room: Room) => {
    if (
      !window.confirm(
        `Remove ${room.name}? Its jobs stay in the house but will not belong to an area.`,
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

  const closeRoomModal = () => {
    setAddOpen(false);
    setEditingRoom(null);
    setNewRoomName("");
    setNewRoomEmoji("");
  };

  const modalOpen = addOpen || Boolean(editingRoom);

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

      {reviewDue && (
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
                  Walk the areas, retire what no longer fits, and layer in what
                  is missing. Mark the review done when the rhythm feels right.
                </p>
              </div>
            </div>
            <Button
              type="button"
              size="sm"
              variant="secondary"
              disabled={pendingKey === "review"}
              onClick={() => run("review", completeRoutineReviewAction)}
            >
              {pendingKey === "review" ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <CheckCircle2 className="h-3.5 w-3.5" />
              )}
              Mark the review done
            </Button>
          </div>
        </Card>
      )}

      <div className="flex flex-col gap-3 rounded-2xl bg-wash/70 px-4 py-3.5 text-[11px] text-muted sm:flex-row sm:items-center sm:justify-between">
        <p>
          <span className="font-semibold text-deep">{rooms.length}</span> areas
          <span className="mx-1.5 text-seaglass">·</span>
          <span className="font-semibold text-deep">{totalOpen}</span> open jobs
          filed by area
          {reviewDate && (
            <>
              <span className="mx-1.5 text-seaglass">·</span>
              next review {formatDate(reviewDate, { dateStyle: "medium" })}
            </>
          )}
        </p>
        {admin ? (
          <Button
            type="button"
            size="sm"
            variant="secondary"
            onClick={() => {
              setNewRoomName("");
              setNewRoomEmoji("");
              setAddOpen(true);
            }}
          >
            <Plus className="h-3.5 w-3.5" />
            Add an area
          </Button>
        ) : (
          <span className="text-[10px]">
            Areas are managed by the household admins.
          </span>
        )}
      </div>

      {rooms.length === 0 ? (
        <EmptyState
          icon={<Layers className="h-6 w-6" />}
          title="No areas mapped yet"
          description="Set up the areas in your home to give every job a place to live and a rhythm to follow."
          action={
            <ButtonLink href="/app/setup" variant="primary">
              <Sparkles className="h-4 w-4" />
              Set up the areas
            </ButtonLink>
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
              pendingKey={pendingKey}
              onAddSuggestion={(suggestion) => addSuggestion(room, suggestion)}
              onEdit={() => startEdit(room)}
              onDuplicate={() => duplicateRoom(room)}
              onDelete={() => removeRoom(room)}
            />
          ))}
        </div>
      )}

      <div className="rounded-2xl bg-mist/60 px-4 py-3.5 text-[11px] leading-5 text-muted">
        <span className="font-semibold text-deep">One rhythm at a time.</span>{" "}
        Start with the jobs already here. Layer in the next stage after a week or
        so, once the first routine feels normal. The heat in each area is worked
        out from when its jobs were last done, so nothing needs a manual priority.
      </div>

      <Modal
        open={modalOpen}
        onClose={closeRoomModal}
        title={editingRoom ? "Edit this area" : "Add an area"}
        description={
          editingRoom
            ? "Rename it or choose a different emoji."
            : "Give a space in your home its own place in the house."
        }
        size="md"
      >
        <div className="space-y-4">
          <Field label="Area name" htmlFor="room-name">
            <input
              id="room-name"
              value={newRoomName}
              onChange={(event) => setNewRoomName(event.target.value)}
              placeholder="e.g. Childcare"
              maxLength={60}
              className={inputClass}
              autoFocus
            />
          </Field>
          <div>
            <p className="mb-2 text-[12px] font-semibold uppercase tracking-[0.12em] text-muted">
              Emoji — optional
            </p>
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => setNewRoomEmoji("")}
                className={cn(
                  "h-9 rounded-xl border px-3 text-[10.5px] font-semibold transition-colors",
                  newRoomEmoji === ""
                    ? "border-deep bg-deep text-white"
                    : "border-line bg-paper text-muted hover:border-seaglass hover:text-deep",
                )}
                aria-pressed={newRoomEmoji === ""}
              >
                No emoji
              </button>
              {ROOM_EMOJIS.map((emoji) => (
                <button
                  key={emoji}
                  type="button"
                  onClick={() => setNewRoomEmoji(emoji)}
                  className={cn(
                    "flex h-9 w-9 items-center justify-center rounded-xl border text-base transition-colors",
                    newRoomEmoji === emoji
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
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <input
                id="room-emoji"
                value={newRoomEmoji}
                onChange={(event) => setNewRoomEmoji(event.target.value)}
                maxLength={12}
                placeholder="Type any emoji"
                aria-label="Custom area emoji"
                aria-describedby="room-emoji-hint"
                className={cn(inputClass, "h-9 w-36 text-center text-lg")}
              />
              <p id="room-emoji-hint" className="text-[10px] leading-4 text-muted">
                Tap an emoji to choose it, or type your own. Leave empty for no emoji.
              </p>
            </div>
          </div>
          <div className="flex justify-end gap-2 border-t border-line pt-4">
            <Button type="button" variant="ghost" onClick={closeRoomModal}>
              Cancel
            </Button>
            <Button
              type="button"
              disabled={pendingKey === "create-room" || pendingKey === `update-${editingRoom?.id}`}
              onClick={() => submitRoom(editingRoom ?? undefined)}
            >
              {pendingKey === "create-room" ||
              pendingKey === `update-${editingRoom?.id}` ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : editingRoom ? (
                <Pencil className="h-4 w-4" />
              ) : (
                <Plus className="h-4 w-4" />
              )}
              {editingRoom ? "Save area" : "Add area"}
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
