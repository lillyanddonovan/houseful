import { redirect } from "next/navigation";
import { LoginForm } from "@/components/login-form";
import {
  displayNameFor,
  getMembership,
  getOptionalUser,
} from "@/lib/auth";
import { safeNextPath } from "@/lib/utils";
import { isSupabaseConfigured } from "@/lib/supabase/config";

export const metadata = { title: "Sign in" };
export const dynamic = "force-dynamic";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{
    invite?: string;
    mode?: string;
    next?: string;
    error?: string;
    sent?: string;
    method?: string;
  }>;
}) {
  if (!isSupabaseConfigured()) redirect("/setup");

  const params = await searchParams;
  const invite = (params.invite ?? "").trim().toUpperCase();
  const mode = params.mode === "signup" ? "signup" : "signin";
  const next = safeNextPath(params.next);
  const initialError = params.error?.slice(0, 260);
  const initialSent = params.sent?.slice(0, 300);
  const defaultMethod =
    params.method === "magic"
      ? "magic"
      : params.method === "reset"
        ? "reset"
        : "password";

  const user = await getOptionalUser();
  let signedIn: {
    label: string;
    email?: string;
    continueHref: string;
  } | null = null;
  if (user) {
    const membership = await getMembership();
    signedIn = {
      label: displayNameFor(user),
      email: user.email,
      continueHref: membership
        ? next
        : invite
          ? `/onboarding?invite=${invite}`
          : "/onboarding",
    };
  }

  return (
    <LoginForm
      invite={invite}
      defaultIntent={mode}
      defaultMethod={defaultMethod}
      next={next}
      initialError={initialError}
      initialSent={initialSent}
      signedIn={signedIn}
    />
  );
}
