import { Suspense } from "react";
import { cookies, headers } from "next/headers";
import { SettingsView } from "@/components/settings-view";
import { PageHeader } from "@/components/ui";
import { requireHousehold } from "@/lib/auth";
import { requestOriginFrom } from "@/lib/request-origin";
import {
  displayPreferencesReady,
  fairnessSchemaReady,
  feedSchemaReady,
  getHouseholdVacations,
  vacationsSchemaReady,
} from "@/lib/data";

export const metadata = { title: "Settings" };

export default async function SettingsPage() {
  const cookieStore = await cookies();
  const initialSharedDevice =
    cookieStore.get("houseful_shared_device_mode")?.value === "on";

  return (
    <div>
      <PageHeader
        eyebrow="Settings"
        title="Make the house work your way."
      />
      <Suspense fallback={<SettingsLoading />}>
        <SettingsContent initialSharedDevice={initialSharedDevice} />
      </Suspense>
    </div>
  );
}

function SettingsLoading() {
  return (
    <div
      role="status"
      aria-live="polite"
      className="grid items-start gap-5 lg:grid-cols-2"
    >
      {Array.from({ length: 4 }).map((_, index) => (
        <div
          key={index}
          className="animate-pulse rounded-[22px] border border-line bg-paper p-5 shadow-soft"
          aria-hidden="true"
        >
          <div className="h-4 w-32 rounded-full bg-mist" />
          <div className="mt-4 h-11 w-full rounded-xl bg-mist/70" />
          <div className="mt-2 h-11 w-full rounded-xl bg-mist/60" />
        </div>
      ))}
      <span className="sr-only">Loading settings…</span>
    </div>
  );
}

async function SettingsContent({
  initialSharedDevice,
}: {
  initialSharedDevice: boolean;
}) {
  const { supabase, household, member, members } = await requireHousehold();
  const vacationsLookup = vacationsSchemaReady(supabase, household.id).then(
    async (ready) => ({
      ready,
      vacations: ready
        ? await getHouseholdVacations(supabase, household.id)
        : [],
    }),
  );
  const [feedReady, displayReady, fairnessReady, headerList, vacationsState] =
    await Promise.all([
      feedSchemaReady(supabase, household.id),
      displayPreferencesReady(supabase, household.id),
      fairnessSchemaReady(supabase, household.id),
      headers(),
      vacationsLookup,
    ]);
  const { ready: vacationsReady, vacations } = vacationsState;
  const origin = requestOriginFrom(
    headerList.get("x-forwarded-host") ?? headerList.get("host"),
    headerList.get("x-forwarded-proto"),
    process.env.NODE_ENV === "development" ? "http" : "https",
  );

  return (
    <SettingsView
      household={household}
      member={member}
      members={members}
      origin={origin}
      feedReady={feedReady}
      displayReady={displayReady}
      vacations={vacations}
      vacationsReady={vacationsReady}
      fairnessReady={fairnessReady}
      initialSharedDevice={initialSharedDevice}
    />
  );
}
