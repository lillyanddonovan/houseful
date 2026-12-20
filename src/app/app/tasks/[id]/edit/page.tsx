import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Clock } from "lucide-react";
import { TaskEditorPage } from "@/components/task-editor-page";
import { ButtonLink, Card } from "@/components/ui";
import { requireHousehold } from "@/lib/auth";
import {
  getHouseholdRooms,
  getHouseholdTask,
  getHouseholdTasks,
} from "@/lib/data";
import { canEditTask } from "@/lib/permissions";
import { safeReturnTo, withQuery } from "@/lib/return-to";
import { isFixedDayTask } from "@/lib/utils";

export const metadata = { title: "Edit task" };

export default async function EditTaskPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ returnTo?: string }>;
}) {
  const [{ id }, query] = await Promise.all([params, searchParams]);
  const { supabase, household, member, members } = await requireHousehold();
  const [task, rooms, tasks] = await Promise.all([
    getHouseholdTask(supabase, household.id, id),
    getHouseholdRooms(supabase, household.id),
    getHouseholdTasks(supabase, household.id),
  ]);
  if (!task) notFound();

  const fallback = task.room_id
    ? `/app/areas/${task.room_id}?view=all`
    : "/app/areas/whole-house?view=all";
  const returnTo = safeReturnTo(query.returnTo, fallback);
  const allowed = canEditTask(
    member,
    household,
    task,
    member.user_id ?? "",
  );

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <ButtonLink href={returnTo} variant="ghost" size="sm">
        <ArrowLeft className="h-4 w-4" />
        Back
      </ButtonLink>
      <Card className="p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-teal">
              Tasks
            </p>
            <h1 className="mt-1 font-display text-2xl font-medium tracking-[-0.03em] text-deep">
              Edit task
            </h1>
          </div>
          {allowed && task.status !== "done" && !isFixedDayTask(task) && (
            <Link
              href={withQuery(`/app/tasks/${task.id}/move`, { returnTo })}
              className="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-line bg-paper px-3 text-[11px] font-semibold text-muted transition-colors hover:border-seaglass hover:text-deep focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal sm:min-h-9"
            >
              <Clock className="h-3 w-3" aria-hidden="true" />
              Move to a date
            </Link>
          )}
        </div>
        <p className="mt-1 text-[11.5px] leading-5 text-muted">
          {task.title}
        </p>
        <div className="mt-5">
          {allowed ? (
            <TaskEditorPage
              task={task}
              members={members}
              rooms={rooms}
              currentMember={member}
              dependencyOptions={tasks}
              returnTo={returnTo}
            />
          ) : (
            <p className="rounded-xl bg-wash px-3.5 py-3 text-[12px] leading-5 text-muted">
              You do not have permission to edit this task.
            </p>
          )}
        </div>
      </Card>
    </div>
  );
}
