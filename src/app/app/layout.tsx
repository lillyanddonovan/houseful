import Link from "next/link";
import { ArrowRight, Eye } from "lucide-react";
import { AppNavigation } from "@/components/app-navigation";
import { HouseholdNudges } from "@/components/household-nudges";
import { OfflineBanner } from "@/components/offline-banner";
import { PageTracker } from "@/components/page-tracker";
import { requireHousehold } from "@/lib/auth";
import { showKidsCorner } from "@/lib/permissions";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { routineReviewDue } from "@/lib/utils";

export const dynamic = "force-dynamic";

export default async function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { supabase, household, member, members } = await requireHousehold();
  const preview = !isSupabaseConfigured();

  let hasAreas = true;
  if (!preview && !household.setup_completed_at) {
    const { count } = await supabase
      .from("rooms")
      .select("id", { count: "exact", head: true })
      .eq("household_id", household.id);
    hasAreas = (count ?? 0) > 0;
  }

  return (
    <div className="min-h-dvh bg-canvas lg:flex">
      <PageTracker event="app_opened" />
      <AppNavigation
        householdName={household.name}
        member={member}
        memberCount={members.length}
        showKids={showKidsCorner(household, members)}
      />
      <main className="min-h-dvh min-w-0 flex-1 pb-28 lg:pb-0">
        <OfflineBanner />
        {preview && (
          <div className="border-b border-[#eadfc8] bg-[#f6f0e3]">
            <div className="mx-auto flex w-full max-w-6xl flex-col gap-2 px-4 py-2.5 text-[11px] text-[#7c6744] sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-9">
              <p className="flex items-center gap-2 font-medium">
                <Eye className="h-3.5 w-3.5 shrink-0" />
                <span>
                  <strong className="font-semibold">Preview mode</strong> — this
                  is sample data. Connect Supabase to start your real
                  household.
                </span>
              </p>
              <Link
                href="/setup"
                className="inline-flex shrink-0 items-center gap-1 font-semibold text-[#7c6744] underline-offset-2 hover:underline"
              >
                Connect Supabase
                <ArrowRight className="h-3 w-3" />
              </Link>
            </div>
          </div>
        )}
        <div className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 lg:px-9 lg:py-8">
          <HouseholdNudges
            setupComplete={Boolean(household.setup_completed_at)}
            reviewDue={routineReviewDue(household)}
            hasAreas={hasAreas}
          />
          {children}
        </div>
      </main>
    </div>
  );
}
