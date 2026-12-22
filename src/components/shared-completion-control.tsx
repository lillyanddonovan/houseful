"use client";

import type { ReactNode } from "react";
import { completeTaskFormAction } from "@/app/actions/tasks";
import { Avatar } from "@/components/ui";
import { cn } from "@/lib/utils";
import type { HouseholdMember } from "@/lib/types";

/**
 * Shared-device completion trigger. With client JavaScript the summary opens
 * the normal modal picker. If script isn't available, the native <details>
 * opens inline and each member button posts straight to /app/complete, avoiding
 * an extra server-rendered picker page round trip.
 */
export function SharedCompletionControl({
  taskId,
  members,
  returnTo,
  align = "left",
  label,
  className,
  onPick,
  children,
}: {
  taskId: string;
  members: HouseholdMember[];
  returnTo: string;
  align?: "left" | "right";
  label: string;
  className?: string;
  onPick: () => void;
  children: ReactNode;
}) {
  return (
    <details className="relative shrink-0">
      <summary
        className={cn(
          "cursor-pointer list-none [&::-webkit-details-marker]:hidden",
          className,
        )}
        aria-label={label}
        aria-haspopup="dialog"
        onClick={(event) => {
          event.preventDefault();
          onPick();
        }}
      >
        {children}
      </summary>
      <div
        className={cn(
          "absolute top-full z-40 mt-2 w-60 max-w-[80vw] rounded-2xl border border-line bg-paper p-2 text-left shadow-lift",
          align === "right" ? "right-0" : "left-0",
        )}
      >
        <p className="px-2 pb-1.5 pt-1 text-[10.5px] font-semibold uppercase tracking-[0.12em] text-muted">
          Who completed this?
        </p>
        <div className="space-y-1">
          {members.map((member) => (
            <form key={member.id} action={completeTaskFormAction}>
              <input type="hidden" name="taskId" value={taskId} />
              <input type="hidden" name="memberId" value={member.id} />
              <input type="hidden" name="returnTo" value={returnTo} />
              <button
                type="submit"
                className="flex min-h-11 w-full items-center gap-2 rounded-xl border border-transparent px-2 py-1.5 text-left transition-colors hover:border-seaglass hover:bg-wash"
              >
                <Avatar member={member} size="sm" />
                <span className="min-w-0 flex-1 truncate text-[12px] font-semibold text-deep">
                  {member.display_name}
                </span>
                <span className="shrink-0 text-[10px] capitalize text-muted">
                  {member.role}
                </span>
              </button>
            </form>
          ))}
        </div>
      </div>
    </details>
  );
}
