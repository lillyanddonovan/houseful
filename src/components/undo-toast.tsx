"use client";

import { Check, Loader2, Undo2, X } from "lucide-react";
import { formatDate } from "@/lib/utils";

/**
 * A short-lived confirmation after a job is ticked off. It sits above the
 * mobile navigation so an accidental tap can be undone without hunting for the
 * task again.
 */
export function UndoToast({
  title,
  completedOn,
  pending,
  onUndo,
  onDismiss,
}: {
  title: string;
  completedOn?: string;
  pending: boolean;
  onUndo: () => void;
  onDismiss: () => void;
}) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed inset-x-3 bottom-24 z-50 mx-auto flex max-w-md items-center gap-3 rounded-2xl border border-white/10 bg-deep px-4 py-3 text-white shadow-lift lg:bottom-6"
    >
      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white/12 text-seaglass">
        <Check className="h-4 w-4" strokeWidth={3} />
      </span>
      <p className="min-w-0 flex-1 truncate text-[12.5px]">
        <span className="font-semibold">
          {completedOn
            ? `Logged for ${formatDate(completedOn, {
                weekday: "short",
                day: "numeric",
                month: "short",
              })}:`
            : "Done:"}
        </span>{" "}
        {title}
      </p>
      <button
        type="button"
        onClick={onUndo}
        disabled={pending}
        className="inline-flex h-11 shrink-0 items-center gap-1.5 rounded-xl bg-white px-3 text-[12px] font-semibold text-deep transition-opacity disabled:opacity-50"
      >
        {pending ? (
          <Loader2 className="h-3 w-3 animate-spin" />
        ) : (
          <Undo2 className="h-3 w-3" />
        )}
        Undo
      </button>
      <button
        type="button"
        onClick={onDismiss}
        aria-label="Dismiss"
        className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-white/80 transition-colors hover:bg-white/10 hover:text-white"
      >
        <X className="h-4 w-4" />
      </button>
    </div>
  );
}
