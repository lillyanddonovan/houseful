"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { completeTaskAction, reopenTaskAction } from "@/app/actions/tasks";

type UndoEntry = {
  taskId: string;
  title: string;
};

/**
 * Completion should feel instant. The task disappears from the list straight
 * away, the server write happens in the background, and a short undo window
 * makes an accidental tap recoverable.
 */
export function useTaskCompletion(onError: (message: string) => void) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [optimisticDone, setOptimisticDone] = useState<string[]>([]);
  const [undo, setUndo] = useState<UndoEntry | null>(null);

  useEffect(() => {
    if (!undo) return;
    const timer = window.setTimeout(() => setUndo(null), 7000);
    return () => window.clearTimeout(timer);
  }, [undo]);

  const complete = (taskId: string, title: string, targetMemberId?: string) => {
    setOptimisticDone((current) =>
      current.includes(taskId) ? current : [...current, taskId],
    );
    setUndo({ taskId, title });

    startTransition(async () => {
      const result = await completeTaskAction(taskId, targetMemberId);
      if (result?.error) {
        // Put the task back where it was and tell the household what happened.
        setOptimisticDone((current) => current.filter((id) => id !== taskId));
        setUndo(null);
        onError(result.error);
        return;
      }
      router.refresh();
    });
  };

  const undoLast = () => {
    if (!undo) return;
    const taskId = undo.taskId;
    setUndo(null);

    startTransition(async () => {
      const result = await reopenTaskAction(taskId);
      if (result?.error) {
        onError(result.error);
        return;
      }
      setOptimisticDone((current) => current.filter((id) => id !== taskId));
      router.refresh();
    });
  };

  return {
    pending,
    optimisticDone,
    undo,
    complete,
    undoLast,
    dismissUndo: () => setUndo(null),
  };
}
