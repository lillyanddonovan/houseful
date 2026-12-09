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
        title="A week that fits real life."
        description="See what each day actually asks of you. Houseful spreads the jobs that need attention so no day gets overloaded, and rolls anything unfinished forward."
      />
      <CalendarView tasks={tasks} member={member} />
    </div>
  );
}
