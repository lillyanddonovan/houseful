import Link from "next/link";
import { ArrowRight, Eye, KeyRound, Sparkles } from "lucide-react";
import { RoomSetupWizard } from "@/components/room-setup-wizard";
import { ButtonLink, Card, PageHeader } from "@/components/ui";
import { requireHousehold } from "@/lib/auth";
import { getHouseholdRooms, getHouseholdTasks } from "@/lib/data";
import { isAdmin } from "@/lib/permissions";
import { isSupabaseConfigured } from "@/lib/supabase/config";

export const metadata = { title: "Set up your rooms" };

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
      <PageHeader
        eyebrow="Room setup"
        title="Give every job a place to live."
        description="Walk through the house room by room. Pick the spaces that matter, keep the starter jobs that fit, and deal them out between the adults."
        action={
          <div className="flex flex-wrap items-center gap-2">
            <ButtonLink href="/app/rooms" variant="secondary" size="sm">
              <Sparkles className="h-3.5 w-3.5" />
              Rooms & rhythms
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
              You are looking at sample rooms and jobs. Saving needs Supabase
              connected. The setup guide walks through the two migrations and the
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
            An admin sets up the rooms.
          </p>
          <p className="mt-2 max-w-xl text-[12px] leading-5 text-muted">
            Room setup changes the shape of the whole house, so it is kept to the
            owner and admins. You can still see every room and its jobs on the
            rooms page.
          </p>
          <ButtonLink
            href="/app/rooms"
            variant="secondary"
            size="sm"
            className="mt-4"
          >
            See the rooms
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
        <span className="font-semibold text-deep">Two weeks, not one night.</span>{" "}
        This first pass adds only the starter jobs. The next stages live on the
        rooms page, ready to layer in when the first rhythm feels normal. A
        routine review is prompted about every two months.
      </div>
    </div>
  );
}
