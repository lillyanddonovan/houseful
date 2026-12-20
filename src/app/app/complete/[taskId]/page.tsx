import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { completeTaskFormAction } from "@/app/actions/tasks";
import { Avatar, ButtonLink, Card } from "@/components/ui";
import { requireHousehold } from "@/lib/auth";
import { isAdult } from "@/lib/permissions";
import { getHouseholdTask } from "@/lib/data";

export const metadata = { title: "Who completed this task?" };

function safeReturnTo(value: string | undefined) {
  return value && value.startsWith("/app") && !value.startsWith("//")
    ? value
    : "/app";
}

export default async function CompleteTaskPage({
  params,
  searchParams,
}: {
  params: Promise<{ taskId: string }>;
  searchParams: Promise<{ returnTo?: string; error?: string }>;
}) {
  const [{ taskId }, query] = await Promise.all([params, searchParams]);
  const returnTo = safeReturnTo(query.returnTo);
  const error = query.error?.slice(0, 260);
  const { supabase, household, member, members } = await requireHousehold();
  const creditMembers = isAdult(member) ? members : [member];
  const task = await getHouseholdTask(supabase, household.id, taskId);
  if (!task) notFound();
  if (task.status === "done") redirect(returnTo);

  return (
    <div className="mx-auto max-w-xl space-y-4">
      <ButtonLink href={returnTo} variant="ghost" size="sm">
        <ArrowLeft className="h-4 w-4" />
        Back
      </ButtonLink>
      <Card className="p-5">
        <h1 className="font-display text-2xl font-medium tracking-[-0.025em] text-deep">
          Who completed this task?
        </h1>
        <p className="mt-1.5 text-sm leading-6 text-muted">{task.title}</p>
        <p className="mt-2 text-[11.5px] leading-5 text-muted">
          Shared device mode is on for this device. Choose who actually did this
          task so they get the credit.
        </p>
        {error && (
          <p
            role="alert"
            className="mt-3 rounded-xl bg-[#f7eae5] px-3.5 py-2.5 text-[12px] leading-5 text-[#98543f]"
          >
            {error}
          </p>
        )}
        <div className="mt-4 space-y-2">
          {creditMembers.map((member) => (
            <form key={member.id} action={completeTaskFormAction}>
              <input type="hidden" name="taskId" value={task.id} />
              <input type="hidden" name="memberId" value={member.id} />
              <input type="hidden" name="returnTo" value={returnTo} />
              <button
                type="submit"
                className="flex min-h-12 w-full items-center gap-3 rounded-2xl border border-line bg-paper px-3.5 py-2.5 text-left transition-colors hover:border-seaglass hover:bg-wash"
              >
                <Avatar member={member} size="md" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[13px] font-semibold text-deep">
                    {member.display_name}
                  </span>
                  <span className="block text-[10.5px] capitalize text-muted">
                    {member.role}
                  </span>
                </span>
              </button>
            </form>
          ))}
        </div>
        <Link
          href={returnTo}
          className="mt-4 inline-flex min-h-11 w-full items-center justify-center rounded-2xl border border-line bg-paper px-4 text-[13px] font-medium text-deep transition-colors hover:border-seaglass hover:bg-wash"
        >
          Cancel
        </Link>
      </Card>
    </div>
  );
}
