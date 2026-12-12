"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { completeTaskAction, reopenTaskAction } from "@/app/actions/tasks";

type UndoEntry = {
  taskId: string;
  title: string;
};

/** How long the row stays visible with a line through it before it leaves. */
const STRIKE_MS = 420;

/**
 * Completion should feel instant. The row first gets a short strike-through
 * beat, then disappears while the server write happens in the background. A
 * seven-second undo window makes an accidental tap recoverable.
 */
export function useTaskCompletion(onError: (message: string) => void) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [optimisticDone, setOptimisticDone] = useState<string[]>([]);
  const [finishing, setFinishing] = useState<string[]>([]);
  const [undo, setUndo] = useState<UndoEntry | null>(null);
  const timers = useRef(new Map<string, ReturnType<typeof setTimeout>>());

  useEffect(() => {
    if (!undo) return;
    const timer = window.setTimeout(() => setUndo(null), 7000);
    return () => window.clearTimeout(timer);
  }, [undo]);

  useEffect(() => {
    const active = timers.current;
    return () => {
      for (const timer of active.values()) clearTimeout(timer);
      active.clear();
    };
  }, []);

  const run = (
    taskId: string,
    title: string,
    targetMemberId?: string,
  ) => {
    setFinishing((current) => current.filter((id) => id !== taskId));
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

  const complete = (taskId: string, title: string, targetMemberId?: string) => {
    if (finishing.includes(taskId) || optimisticDone.includes(taskId)) return;
    setFinishing((current) =>
      current.includes(taskId) ? current : [...current, taskId],
    );
    const timer = setTimeout(() => {
      timers.current.delete(taskId);
      run(taskId, title, targetMemberId);
    }, STRIKE_MS);
    timers.current.set(taskId, timer);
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
    finishing,
    undo,
    complete,
    undoLast,
    dismissUndo: () => setUndo(null),
  };
}
