import { ArrowRight, KeyRound } from "lucide-react";
import { Logo } from "@/components/logo";
import { Button, ButtonLink, Field, inputClass } from "@/components/ui";

export function ResetPasswordForm({
  email,
  hasSession,
  initialError,
}: {
  email: string;
  hasSession: boolean;
  initialError?: string;
}) {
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
          <form
            method="post"
            action="/auth/update-password"
            className="mt-6 space-y-4"
          >
            <Field
              label="New password"
              htmlFor="new-password"
              hint="At least 8 characters"
            >
              <input
                id="new-password"
                name="password"
                type="password"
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
                name="confirmPassword"
                type="password"
                required
                minLength={8}
                placeholder="••••••••"
                className={inputClass}
                autoComplete="new-password"
              />
            </Field>

            {initialError && (
              <p
                role="alert"
                className="rounded-xl bg-[#f7eae5] px-3.5 py-2.5 text-[12px] leading-5 text-[#98543f]"
              >
                {initialError}
              </p>
            )}

            <Button type="submit" size="lg" className="w-full">
              <ArrowRight className="h-4 w-4" />
              Save new password
            </Button>
          </form>
        )}
      </div>
    </div>
  );
}
