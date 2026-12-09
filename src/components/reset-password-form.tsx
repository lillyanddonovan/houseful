"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, Check, KeyRound, Loader2 } from "lucide-react";
import { Logo } from "@/components/logo";
import { Button, ButtonLink, Field, inputClass } from "@/components/ui";
import { createClient } from "@/lib/supabase/client";

export function ResetPasswordForm({
  email,
  hasSession,
}: {
  email: string;
  hasSession: boolean;
}) {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);

    if (password.length < 8) {
      setError("Use at least 8 characters for your new password.");
      return;
    }
    if (password !== confirm) {
      setError("The two passwords do not match.");
      return;
    }

    setPending(true);
    try {
      const supabase = createClient();
      const { error: updateError } = await supabase.auth.updateUser({
        password,
      });
      if (updateError) {
        setError(updateError.message);
        return;
      }
      setDone(true);
      router.push("/app");
      router.refresh();
    } catch {
      setError("Could not update your password. Please try again.");
    } finally {
      setPending(false);
    }
  };

  return (
    <div className="flex min-h-dvh flex-col justify-center bg-canvas px-4 py-10 sm:px-8">
      <div className="mx-auto w-full max-w-sm">
        <Logo href="/" />

        <div className="mt-10">
          <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-teal">
            Account recovery
          </p>
          <h1 className="mt-2 font-display text-[2.1rem] font-medium leading-[1.05] tracking-[-0.035em] text-deep">
            Choose a new password.
          </h1>
          <p className="mt-2 text-[12.5px] leading-6 text-muted">
            {hasSession
              ? email
                ? `Setting a new password for ${email}.`
                : "Enter your new password below."
              : "This reset link has expired or is missing a session. Request a fresh link from sign in."}
          </p>
        </div>

        {!hasSession ? (
          <div className="mt-6 space-y-3">
            <ButtonLink href="/login" size="lg" className="w-full">
              <KeyRound className="h-4 w-4" />
              Back to sign in
            </ButtonLink>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            <Field
              label="New password"
              htmlFor="new-password"
              hint="At least 8 characters"
            >
              <input
                id="new-password"
                type="password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                required
                minLength={8}
                placeholder="••••••••"
                className={inputClass}
                autoComplete="new-password"
              />
            </Field>

            <Field label="Confirm password" htmlFor="confirm-password">
              <input
                id="confirm-password"
                type="password"
                value={confirm}
                onChange={(event) => setConfirm(event.target.value)}
                required
                minLength={8}
                placeholder="••••••••"
                className={inputClass}
                autoComplete="new-password"
              />
            </Field>

            {error && (
              <p
                role="alert"
                className="rounded-xl bg-[#f7eae5] px-3.5 py-2.5 text-[12px] leading-5 text-[#98543f]"
              >
                {error}
              </p>
            )}

            {done && (
              <p
                role="status"
                className="flex items-start gap-2 rounded-xl bg-[#e7f0ef] px-3.5 py-2.5 text-[12px] leading-5 text-[#3f6668]"
              >
                <Check className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                Password updated. Taking you to your house…
              </p>
            )}

            <Button type="submit" size="lg" className="w-full" disabled={pending || done}>
              {pending ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <ArrowRight className="h-4 w-4" />
              )}
              Save new password
            </Button>
          </form>
        )}
      </div>
    </div>
  );
}
