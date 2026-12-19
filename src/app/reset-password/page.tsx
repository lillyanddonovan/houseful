import { redirect } from "next/navigation";
import { ResetPasswordForm } from "@/components/reset-password-form";
import { getOptionalUser } from "@/lib/auth";
import { isSupabaseConfigured } from "@/lib/supabase/config";

export const metadata = { title: "Reset password" };
export const dynamic = "force-dynamic";

export default async function ResetPasswordPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  if (!isSupabaseConfigured()) redirect("/setup");

  const [user, params] = await Promise.all([
    getOptionalUser(),
    searchParams,
  ]);

  return (
    <ResetPasswordForm
      email={user?.email ?? ""}
      hasSession={Boolean(user)}
      initialError={params.error?.slice(0, 260)}
    />
  );
}
