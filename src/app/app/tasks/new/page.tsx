import { ArrowLeft } from "lucide-react";
import { TaskEditorPage } from "@/components/task-editor-page";
import { ButtonLink, Card } from "@/components/ui";
import { requireHousehold } from "@/lib/auth";
import { getHouseholdRooms, getHouseholdTasks } from "@/lib/data";
import { canCreateTask } from "@/lib/permissions";
import { safeReturnTo } from "@/lib/return-to";

export const metadata = { title: "Add task" };

export default async function NewTaskPage({
  searchParams,
}: {
  searchParams: Promise<{ area?: string; returnTo?: string }>;
}) {
  const query = await searchParams;
  const { supabase, household, member, members } = await requireHousehold();
  const [rooms, tasks] = await Promise.all([
    getHouseholdRooms(supabase, household.id),
    getHouseholdTasks(supabase, household.id),
  ]);
  const area = rooms.find((room) => room.id === query.area);
  const returnTo = safeReturnTo(
    query.returnTo,
    area ? `/app/areas/${area.id}?view=all` : "/app",
  );
  const allowed = canCreateTask(member, household);

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <ButtonLink href={returnTo} variant="ghost" size="sm">
        <ArrowLeft className="h-4 w-4" />
        Back
      </ButtonLink>
      <Card className="p-5">
        <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-teal">
          Tasks
        </p>
        <h1 className="mt-1 font-display text-2xl font-medium tracking-[-0.03em] text-deep">
          Add a task{area ? ` to ${area.name}` : ""}
        </h1>
        <p className="mt-1 text-[11.5px] leading-5 text-muted">
          Add a job to the house, choose its rhythm and decide who owns it.
        </p>
        <div className="mt-5">
          {allowed ? (
            <TaskEditorPage
              members={members}
              rooms={rooms}
              currentMember={member}
              defaultRoomId={area?.id}
              dependencyOptions={tasks}
              returnTo={returnTo}
            />
          ) : (
            <p className="rounded-xl bg-wash px-3.5 py-3 text-[12px] leading-5 text-muted">
              You do not have permission to add tasks in this household.
            </p>
          )}
        </div>
      </Card>
    </div>
  );
}
