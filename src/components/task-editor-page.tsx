"use client";

import { useRouter } from "next/navigation";
import { TaskForm } from "@/components/task-form";
import type {
  HouseholdMember,
  Room,
  Task,
} from "@/lib/types";

/**
 * Full-page task editor used by the native task links so editing works from
 * any device (including shared tablets where the old modal could be blocked
 * by hydration limits). Saving returns to the area the person came from.
 */
export function TaskEditorPage({
  task,
  members,
  rooms,
  currentMember,
  defaultRoomId,
  dependencyOptions,
  returnTo,
}: {
  task?: Task;
  members: HouseholdMember[];
  rooms: Room[];
  currentMember: HouseholdMember;
  defaultRoomId?: string;
  dependencyOptions: Task[];
  returnTo: string;
}) {
  const router = useRouter();
  return (
    <TaskForm
      task={task}
      members={members}
      rooms={rooms}
      currentMember={currentMember}
      defaultRoomId={defaultRoomId}
      dependencyOptions={dependencyOptions}
      returnTo={returnTo}
      onDone={() => {
        router.push(returnTo);
        router.refresh();
      }}
    />
  );
}
