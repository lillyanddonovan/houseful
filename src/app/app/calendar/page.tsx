import { CalendarView } from "@/components/calendar-view";
import { PageHeader } from "@/components/ui";
import { requireHousehold } from "@/lib/auth";
import { getHouseholdTasks } from "@/lib/data";

export const metadata = { title: "Calendar" };

export default async function CalendarPage() {
  const { supabase, household, member } = await requireHousehold();
  const tasks = await getHouseholdTasks(supabase, household.id);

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
        planMinutes={household.plan_minutes}
      />
    </div>
  );
}
