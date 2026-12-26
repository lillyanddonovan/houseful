"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { completeTaskAction, reopenTaskAction } from "@/app/actions/tasks";
import { toDateKey } from "@/lib/utils";

type UndoEntry = {
  taskId: string;
  title: string;
  /** Local date key when a completion was logged for an earlier day. */
  completedOn?: string;
};

const EMPTY_FINISHING: string[] = [];

/**
 * Completion should feel instant. The row leaves the list on the tap, the
 * server write happens right away in the background, and a seven-second undo
 * window makes an accidental tap recoverable. The server action revalidates
 * the route, so a second client-side refresh would only duplicate the work.
 */
export function useTaskCompletion(onError: (message: string) => void) {
  const [, startCompleteTransition] = useTransition();
  const [undoPending, startUndoTransition] = useTransition();
  const [optimisticDone, setOptimisticDone] = useState<string[]>([]);
  const [undo, setUndo] = useState<UndoEntry | null>(null);
  const inFlight = useRef(new Map<string, Promise<unknown>>());

  useEffect(() => {
    if (!undo) return;
    const timer = window.setTimeout(() => setUndo(null), 7000);
    return () => window.clearTimeout(timer);
  }, [undo]);

  const complete = (
    taskId: string,
    title: string,
    targetMemberId?: string,
    sharedDevice = false,
    completedAt?: string,
  ) => {
    if (optimisticDone.includes(taskId)) return;
    const completedOn =
      completedAt && toDateKey(new Date(completedAt)) !== toDateKey(new Date())
        ? toDateKey(new Date(completedAt))
        : undefined;
    setOptimisticDone((current) =>
      current.includes(taskId) ? current : [...current, taskId],
    );
    setUndo({ taskId, title, completedOn });

    startCompleteTransition(async () => {
      const request = completeTaskAction(
        taskId,
        targetMemberId,
        sharedDevice,
        completedAt,
      );
      inFlight.current.set(taskId, request);
      const result = await request;
      if (inFlight.current.get(taskId) === request) {
        inFlight.current.delete(taskId);
      }
      if (result?.error) {
        // Put the task back where it was and tell the household what happened.
        setOptimisticDone((current) => current.filter((id) => id !== taskId));
        setUndo(null);
        onError(result.error);
      }
    });
  };

  const undoLast = () => {
    if (!undo) return;
    const taskId = undo.taskId;
    const pendingCompletion = inFlight.current.get(taskId);
    setUndo(null);
    // Bring the row back right away while the reopen call catches up.
    setOptimisticDone((current) => current.filter((id) => id !== taskId));

    startUndoTransition(async () => {
      // If Undo was tapped while the completion was still being written, let
      // that finish first so the reopen cannot be overwritten by it.
      if (pendingCompletion) await pendingCompletion.catch(() => undefined);
      const result = await reopenTaskAction(taskId);
      if (result?.error) {
        setOptimisticDone((current) =>
          current.includes(taskId) ? current : [...current, taskId],
        );
        onError(result.error);
      }
    });
  };

  return {
    // Only the Undo request is surfaced as busy; the completed row has already
    // left the list optimistically while the write finishes in the background.
    pending: undoPending,
    optimisticDone,
    finishing: EMPTY_FINISHING,
    undo,
    complete,
    undoLast,
    dismissUndo: () => setUndo(null),
  };
}
