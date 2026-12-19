"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Pencil } from "lucide-react";
import { updateRoomAction } from "@/app/actions/rooms";
import { Modal } from "@/components/modal";
import { Button, Field, inputClass } from "@/components/ui";
import { ROOM_EMOJIS } from "@/lib/room-catalog";
import { cn } from "@/lib/utils";
import type { Room } from "@/lib/types";

/**
 * Shared rename/edit dialog for an existing area. Used from the areas list and
 * from the area's own page so names can be changed at any time after setup.
 */
export function AreaEditModal({
  room,
  onClose,
  onSaved,
}: {
  room: Room;
  onClose: () => void;
  onSaved?: (message?: string) => void;
}) {
  const router = useRouter();
  const [name, setName] = useState(room.name);
  const [emoji, setEmoji] = useState(room.emoji ?? "");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const save = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) {
      setError("Give the area a name.");
      return;
    }
    setError(null);

    startTransition(async () => {
      const formData = new FormData();
      formData.set("roomId", room.id);
      formData.set("name", trimmed);
      formData.set("emoji", emoji.trim());

      const result = await updateRoomAction(null, formData);
      if (result?.error) {
        setError(result.error);
        return;
      }
      router.refresh();
      onSaved?.(result?.success);
      onClose();
    });
  };

  return (
    <Modal
      open
      onClose={onClose}
      title="Rename or edit this area"
      description="Change the area name or choose a different emoji."
      size="md"
    >
      <form onSubmit={save} className="space-y-4">
        <Field label="Area name" htmlFor={`area-name-${room.id}`}>
          <input
            id={`area-name-${room.id}`}
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="e.g. Childcare"
            maxLength={60}
            required
            className={inputClass}
            autoFocus
            data-autofocus
          />
        </Field>
        <div>
          <p className="mb-2 text-[12px] font-semibold uppercase tracking-[0.12em] text-muted">
            Emoji — optional
          </p>
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => setEmoji("")}
              className={cn(
                "h-9 rounded-xl border px-3 text-[10.5px] font-semibold transition-colors",
                emoji === ""
                  ? "border-deep bg-deep text-white"
                  : "border-line bg-paper text-muted hover:border-seaglass hover:text-deep",
              )}
              aria-pressed={emoji === ""}
            >
              No emoji
            </button>
            {ROOM_EMOJIS.map((item) => (
              <button
                key={item}
                type="button"
                onClick={() => setEmoji(item)}
                className={cn(
                  "flex h-9 w-9 items-center justify-center rounded-xl border text-base transition-colors",
                  emoji === item
                    ? "border-deep bg-deep"
                    : "border-line bg-paper hover:border-seaglass",
                )}
                aria-label={`Use ${item}`}
                title={`Use ${item}`}
              >
                {item}
              </button>
            ))}
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <input
              id={`area-emoji-${room.id}`}
              value={emoji}
              onChange={(event) => setEmoji(event.target.value)}
              maxLength={12}
              placeholder="Type any emoji"
              aria-label="Custom area emoji"
              aria-describedby={`area-emoji-hint-${room.id}`}
              className={cn(inputClass, "h-9 w-36 text-center text-lg")}
            />
            <p
              id={`area-emoji-hint-${room.id}`}
              className="text-[10px] leading-4 text-muted"
            >
              Tap an emoji to choose it, or type your own. Leave empty for no
              emoji.
            </p>
          </div>
        </div>
        {error && (
          <p
            role="alert"
            className="rounded-xl bg-[#f7eae5] px-3.5 py-2.5 text-[12px] leading-5 text-[#98543f]"
          >
            {error}
          </p>
        )}
        <div className="flex justify-end gap-2 border-t border-line pt-4">
          <Button
            type="button"
            variant="ghost"
            onClick={onClose}
            disabled={pending}
          >
            Cancel
          </Button>
          <Button type="submit" disabled={pending}>
            {pending ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Pencil className="h-4 w-4" />
            )}
            Save area
          </Button>
        </div>
      </form>
    </Modal>
  );
}
