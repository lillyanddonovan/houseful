import { headers } from "next/headers";
import { SettingsView } from "@/components/settings-view";
import { PageHeader } from "@/components/ui";
import { requireHousehold } from "@/lib/auth";

export const metadata = { title: "House settings" };

export default async function SettingsPage() {
  const { household, member, members } = await requireHousehold();

  const headerList = await headers();
  const host =
    headerList.get("x-forwarded-host") ?? headerList.get("host") ?? "";
  const protocol =
    headerList.get("x-forwarded-proto") ??
    (host.startsWith("localhost") || host.startsWith("127.0.0.1")
      ? "http"
      : "https");
  const origin = host ? `${protocol}://${host}` : "";

  return (
    <div>
      <PageHeader
        eyebrow="House settings"
        title="Make the house work your way."
        description="Your profile, the people who share the load, and the rules that keep things fair. Admins control who can add, edit and complete tasks."
      />
      <SettingsView
        household={household}
        member={member}
        members={members}
        origin={origin}
      />
    </div>
  );
}
