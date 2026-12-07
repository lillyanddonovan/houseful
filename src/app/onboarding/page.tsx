import { OnboardingFlow } from "@/components/onboarding-flow";
import { displayNameFor, requireOnboardingUser } from "@/lib/auth";

export const metadata = { title: "Set up your house" };

export default async function OnboardingPage({
  searchParams,
}: {
  searchParams: Promise<{ invite?: string; mode?: string }>;
}) {
  const user = await requireOnboardingUser();
  const params = await searchParams;
  const invite = (params.invite ?? "").toUpperCase();
  const mode = params.mode === "join" ? "join" : "create";

  return (
    <OnboardingFlow
      defaultName={displayNameFor(user)}
      defaultInvite={invite}
      initialMode={invite ? "join" : mode}
    />
  );
}
