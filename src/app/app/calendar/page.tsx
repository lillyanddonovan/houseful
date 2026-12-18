import { CalendarView } from "@/components/calendar-view";
import { PageHeader } from "@/components/ui";
import { requireHousehold } from "@/lib/auth";
import { getHouseholdTasks } from "@/lib/data";
import { startOfWeek } from "@/lib/utils";

export const metadata = { title: "Calendar" };

export default async function CalendarPage({
  searchParams,
}: {
  searchParams: Promise<{ view?: string; mode?: string }>;
}) {
  const { view, mode } = await searchParams;
  const { supabase, household, member } = await requireHousehold();
  const tasks = await getHouseholdTasks(supabase, household.id, {
    doneSince: new Date(
      startOfWeek().getTime() - 24 * 60 * 60 * 1000,
    ).toISOString(),
  });

  return (
    <div>
      <PageHeader
        eyebrow="Calendar"
        title="Today, with the week in reach."
        description="Start with today’s to-do list, move a job in from the box when you have room, or switch to the week to see how the load is spread."
      />
      <CalendarView
        tasks={tasks}
        member={member}
        household={household}
        planMinutes={household.plan_minutes}
        initialView={view === "all" ? "all" : view === "mine" ? "mine" : undefined}
        initialMode={mode === "week" ? "week" : mode === "day" ? "day" : undefined}
      />
    </div>
  );
}
