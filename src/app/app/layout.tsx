import Link from "next/link";
import { ArrowRight, CalendarDays, Eye } from "lucide-react";
import { AppNavigation } from "@/components/app-navigation";
import { HouseholdNudges } from "@/components/household-nudges";
import { OfflineBanner } from "@/components/offline-banner";
import { PageTracker } from "@/components/page-tracker";
import { requireHousehold } from "@/lib/auth";
import {
  getHouseholdVacations,
  vacationsSchemaReady,
} from "@/lib/data";
import { showKidsCorner } from "@/lib/permissions";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { firstName, formatDate, routineReviewDue } from "@/lib/utils";
import { activeVacations } from "@/lib/vacations";

export const dynamic = "force-dynamic";

export default async function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { supabase, household, member, members } = await requireHousehold();
  const preview = !isSupabaseConfigured();

  const [hasAreas, vacations] = await Promise.all([
    !preview && !household.setup_completed_at
      ? supabase
          .from("rooms")
          .select("id", { count: "exact", head: true })
          .eq("household_id", household.id)
          .then(({ count }) => (count ?? 0) > 0)
      : Promise.resolve(true),
    vacationsSchemaReady(supabase, household.id).then((ready) =>
      ready ? getHouseholdVacations(supabase, household.id) : [],
    ),
  ]);
  const awayNow = activeVacations(vacations);
  const wholeHouseAway = awayNow.find((vacation) => !vacation.member_id);
  const memberAway = awayNow.find(
    (vacation) => vacation.member_id === member.id,
  );
  const awayBanner = wholeHouseAway ?? memberAway ?? awayNow[0] ?? null;
  const awayPerson = awayBanner?.member_id
    ? members.find((person) => person.id === awayBanner.member_id)
    : null;

  return (
    <div className="min-h-dvh bg-canvas lg:flex">
      <PageTracker event="app_opened" />
      <a
        href="#main-content"
        className="sr-only z-[60] rounded-xl bg-deep px-4 py-2.5 text-sm font-semibold text-white focus:not-sr-only focus:fixed focus:left-4 focus:top-4"
      >
        Skip to main content
      </a>
      <AppNavigation
        householdName={household.name}
        member={member}
        memberCount={members.length}
        showKids={showKidsCorner(household, members)}
      />
      <main
        id="main-content"
        tabIndex={-1}
        className="min-h-dvh min-w-0 flex-1 pb-[calc(7rem+env(safe-area-inset-bottom))] outline-none lg:pb-0"
      >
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
        {awayBanner && (
          <div className="border-b border-[#d8e4e3] bg-[#eef4f3]">
            <div className="mx-auto flex w-full max-w-6xl items-start gap-2 px-4 py-2.5 text-[11px] leading-5 text-[#3f6668] sm:items-center sm:px-6 lg:px-9">
              <CalendarDays className="mt-0.5 h-3.5 w-3.5 shrink-0 sm:mt-0" />
              <p>
                <strong className="font-semibold">
                  {awayPerson
                    ? `${firstName(awayPerson.display_name)} is away`
                    : "The whole house is away"}
                </strong>{" "}
                until {formatDate(awayBanner.ends_on)}. Jobs due in that window
                have moved to the first day back.
              </p>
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
