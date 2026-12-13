import Link from "next/link";
import { ArrowRight, Eye, KeyRound, Sparkles } from "lucide-react";
import { PageTracker } from "@/components/page-tracker";
import { RoomSetupWizard } from "@/components/room-setup-wizard";
import { ButtonLink, Card, PageHeader } from "@/components/ui";
import { requireHousehold } from "@/lib/auth";
import { getHouseholdRooms, getHouseholdTasks } from "@/lib/data";
import { isAdmin } from "@/lib/permissions";
import { isSupabaseConfigured } from "@/lib/supabase/config";

export const metadata = { title: "Set up your areas" };

export default async function SetupPage() {
  const { supabase, household, member, members } = await requireHousehold();
  const [rooms, tasks] = await Promise.all([
    getHouseholdRooms(supabase, household.id),
    getHouseholdTasks(supabase, household.id),
  ]);
  const preview = !isSupabaseConfigured();
  const admin = isAdmin(member);

  return (
    <div>
      <PageTracker event="setup_started" />
      <PageHeader
        eyebrow="Area setup"
        title="Give every job a place to live."
        description="Walk through the house area by area. Pick the spaces that matter, choose the jobs that fit, and share them out across the household."
        action={
          <div className="flex flex-wrap items-center gap-2">
            <ButtonLink href="/app/areas" variant="secondary" size="sm">
              <Sparkles className="h-3.5 w-3.5" />
              Areas
            </ButtonLink>
            {preview && (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#f6f0e3] px-3 py-1.5 text-[10px] font-semibold text-[#7c6744]">
                <Eye className="h-3 w-3" />
                Preview data
              </span>
            )}
          </div>
        }
      />

      {preview && (
        <Card className="mb-5 border-[#eadfc8] bg-[#f6f0e3] p-4">
          <p className="flex items-start gap-2 text-[11.5px] leading-5 text-[#7c6744]">
            <KeyRound className="mt-0.5 h-4 w-4 shrink-0" />
            <span>
              You are looking at sample areas and jobs. Saving needs Supabase
              connected. The setup guide walks through the migrations and the
              environment variables.
            </span>
          </p>
          <Link
            href="/setup"
            className="mt-2 inline-flex items-center gap-1 text-[10.5px] font-semibold text-[#7c6744] underline-offset-2 hover:underline"
          >
            Open the connection guide
            <ArrowRight className="h-3 w-3" />
          </Link>
        </Card>
      )}

      {!admin ? (
        <Card className="p-6">
          <p className="font-display text-xl font-medium text-deep">
            An admin sets up the areas.
          </p>
          <p className="mt-2 max-w-xl text-[12px] leading-5 text-muted">
            Area setup changes the shape of the whole house, so it is kept to the
            owner and admins. You can still see every area and its jobs on the
            areas page.
          </p>
          <ButtonLink
            href="/app/areas"
            variant="secondary"
            size="sm"
            className="mt-4"
          >
            See the areas
            <ArrowRight className="h-3.5 w-3.5" />
          </ButtonLink>
        </Card>
      ) : (
        <RoomSetupWizard
          household={household}
          members={members}
          rooms={rooms}
          tasks={tasks}
        />
      )}

      <div className="mt-5 rounded-2xl bg-mist/60 px-4 py-3.5 text-[11px] leading-5 text-muted">
        <span className="font-semibold text-deep">One month, not one night.</span>{" "}
        Pick as many jobs as you like. We recommend starting small. Whatever you
        choose is spread across the first month: no more than three jobs a day in
        the first week, then enough each day to finish everything within the
        month. We will prompt a short review every week for the first month, then
        settle into the usual two-month rhythm.
      </div>
    </div>
  );
}
