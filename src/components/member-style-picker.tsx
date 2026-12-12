"use client";

import { Check } from "lucide-react";
import { MEMBER_COLORS, MEMBER_EMOJIS } from "@/lib/constants";
import { cn } from "@/lib/utils";

export function MemberStylePicker({
  emoji,
  onEmojiChange,
  color,
  onColorChange,
  emojis = MEMBER_EMOJIS,
  emojiLabel = "Emoji",
}: {
  emoji: string;
  onEmojiChange: (value: string) => void;
  color: string;
  onColorChange: (value: string) => void;
  emojis?: string[];
  emojiLabel?: string;
}) {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <div>
        <p className="mb-2 text-[12px] font-semibold uppercase tracking-[0.12em] text-muted">
          {emojiLabel}
        </p>
        <div className="flex flex-wrap gap-1.5">
          {emojis.map((value) => (
            <button
              key={value}
              type="button"
              onClick={() => onEmojiChange(value)}
              className={cn(
                "flex h-9 w-9 items-center justify-center rounded-xl border text-base transition-all",
                emoji === value
                  ? "border-deep bg-deep/5 ring-1 ring-deep"
                  : "border-line bg-paper hover:border-seaglass",
              )}
              aria-label={`Choose ${value}`}
            >
              {value}
            </button>
          ))}
        </div>
        <input type="hidden" name="emoji" value={emoji} />
      </div>
      <div>
        <p className="mb-2 text-[12px] font-semibold uppercase tracking-[0.12em] text-muted">
          Colour
        </p>
        <div className="flex flex-wrap gap-2">
          {MEMBER_COLORS.map((option) => (
            <button
              key={option.value}
              type="button"
              onClick={() => onColorChange(option.value)}
              className={cn(
                "flex h-9 w-9 items-center justify-center rounded-full border-2 transition-all",
                color === option.value
                  ? "border-deep"
                  : "border-transparent hover:scale-105",
              )}
              style={{ backgroundColor: option.value }}
              aria-label={option.name}
            >
              {color === option.value && (
                <Check className="h-4 w-4 text-white" strokeWidth={3} />
              )}
            </button>
          ))}
        </div>
        <input type="hidden" name="color" value={color} />
      </div>
    </div>
  );
}
