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

export default async function SetupPage({
  searchParams,
}: {
  searchParams: Promise<{ duplicate?: string; review?: string; deal?: string }>;
}) {
  const { duplicate, review, deal } = await searchParams;
  const reviewMode = review === "1";
  const dealMode = deal === "1" && !reviewMode;
  const { supabase, household, member, members } = await requireHousehold();
  const [rooms, tasks] = await Promise.all([
    getHouseholdRooms(supabase, household.id),
    getHouseholdTasks(supabase, household.id, { openOnly: true }),
  ]);
  const preview = !isSupabaseConfigured();
  const admin = isAdmin(member);

  return (
    <div>
      {!reviewMode && !dealMode && <PageTracker event="setup_started" />}
      <PageHeader
        eyebrow={
          dealMode ? "Assign tasks" : reviewMode ? "Rhythm check" : "Area setup"
        }
        title={
          dealMode
            ? "Deal the cards."
            : reviewMode
              ? "Time for a rhythm check."
              : "Give every task a place to live."
        }
        description={
          dealMode
            ? "Draw each unassigned task from the deck and deal it to someone in the house."
            : reviewMode
              ? "Go room by room, layer in what is missing, then deal any loose cards to the household."
              : "One area at a time. Pick its tasks, then add the next."
        }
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
              You are looking at sample areas and tasks. Saving needs Supabase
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
            household admins. You can still see every area and its tasks on the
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
          duplicateRoomId={duplicate}
          reviewMode={reviewMode}
          dealMode={dealMode}
        />
      )}

      <div className="mt-5 rounded-2xl bg-mist/60 px-4 py-3.5 text-[11px] leading-5 text-muted">
        <span className="font-semibold text-deep">
          {dealMode
            ? "Unassigned cards first."
            : reviewMode
              ? "One rhythm at a time."
              : "Start small."}
        </span>{" "}
        {dealMode
          ? "Only tasks without an owner start in the deck. Saving keeps everyone’s current tasks and updates who owns each card."
          : reviewMode
            ? "Finish the check to save what fits and clear the rhythm reminder."
            : "Chosen tasks are spread across the first month. You can add more later."}
      </div>
    </div>
  );
}
