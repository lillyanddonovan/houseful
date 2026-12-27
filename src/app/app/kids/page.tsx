import { redirect } from "next/navigation";
import { Sparkles } from "lucide-react";
import { KidsView } from "@/components/kids-view";
import { PageHeader } from "@/components/ui";
import { requireHousehold } from "@/lib/auth";
import { getViewerTimeZone } from "@/lib/request-time-zone";
import { startOfWeekInTimeZone } from "@/lib/time-zone";
import {
  getHouseholdMemberPoints,
  getHouseholdRewards,
  getHouseholdTasks,
  rewardsSchemaReady,
} from "@/lib/data";
import { showKidsCorner } from "@/lib/permissions";

export const metadata = { title: "Kids’ corner" };

export default async function KidsPage() {
  const { supabase, household, member, members } = await requireHousehold();
  if (!showKidsCorner(household, members)) redirect("/app");
  const timeZone = await getViewerTimeZone();
  const [tasks, rewardsReady, rewards, pointTotals] = await Promise.all([
    getHouseholdTasks(supabase, household.id, {
      doneSince: startOfWeekInTimeZone(new Date(), timeZone).toISOString(),
    }),
    rewardsSchemaReady(supabase, household.id),
    getHouseholdRewards(supabase, household.id),
    getHouseholdMemberPoints(supabase, household.id),
  ]);
  const kids = members.filter((person) => person.role === "child");

  return (
    <div>
      <PageHeader
        eyebrow="Kids’ corner"
        title="Little helpers, big stars."
        description="A playful place for the chores that belong to the kids. Every finished chore adds a star to their jar."
        action={
          <div className="inline-flex items-center gap-2 rounded-2xl border border-[#eadfc8] bg-[#f6f0e3] px-3.5 py-2 text-[11px] font-semibold text-[#7c6744]">
            <Sparkles className="h-3.5 w-3.5" />
            {kids.length} {kids.length === 1 ? "kid" : "kids"} helping out
          </div>
        }
      />
      <KidsView
        kids={kids}
        tasks={tasks}
        actor={member}
        rewards={rewards}
        rewardsReady={rewardsReady}
        allTimeTotals={Object.fromEntries(pointTotals)}
      />
    </div>
  );
}
