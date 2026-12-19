"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import type { ActionState } from "@/lib/types";
import { cn } from "@/lib/utils";

/** Refresh server-rendered settings after a successful save. */
export function useRefreshOnSave(state: ActionState) {
  const router = useRouter();
  const success = state?.success;
  useEffect(() => {
    if (success) router.refresh();
  }, [success, router]);
}

/** Shared success/error feedback for every settings form. */
export function SaveFeedback({ state }: { state: ActionState }) {
  if (!state?.error && !state?.success) return null;
  return (
    <p
      role="status"
      aria-live="polite"
      className={cn(
        "rounded-xl px-3.5 py-2.5 text-[11.5px] leading-5",
        state.error
          ? "bg-[#f7eae5] text-[#98543f]"
          : "bg-[#e7f0ef] text-[#3f6668]",
      )}
    >
      {state.error ?? state.success}
    </p>
  );
}
