"use client";

import { useState } from "react";
import {
  ArrowRight,
  Check,
  KeyRound,
  Loader2,
  Mail,
  Sparkles,
} from "lucide-react";
import Link from "next/link";
import { Logo } from "@/components/logo";
import { Button, Field, inputClass } from "@/components/ui";
import { signOutAction } from "@/app/actions/household";
import { createClient } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";

type Intent = "signin" | "signup";
type Method = "password" | "magic" | "reset";

export function LoginForm({
  invite,
  defaultIntent,
  next,
  initialError,
  signedIn,
}: {
  invite: string;
  defaultIntent: Intent;
  next: string;
  initialError?: string;
  signedIn?: {
    label: string;
    email?: string;
    continueHref: string;
  } | null;
}) {
  const [intent, setIntent] = useState<Intent>(defaultIntent);
  const [method, setMethod] = useState<Method>("password");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(initialError ?? null);
  const [sent, setSent] = useState<string | null>(null);

  const nextPath = invite ? `/onboarding?invite=${invite}` : next || "/app";

  const callbackUrl = (target = nextPath) => {
    const url = new URL("/auth/callback", window.location.origin);
    url.searchParams.set("next", target);
    return url.toString();
  };

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    setSent(null);

    if (!email.trim()) {
      setError("Enter your email address.");
      return;
    }

    setPending(true);
    const supabase = createClient();

    const replaceDeviceSession = async () => {
      if (!signedIn) return;
      try {
        await supabase.auth.signOut({ scope: "local" });
      } catch {
        // A partial clear is enough; the new sign-in overwrites the cookies.
      }
    };

    try {
      if (method === "reset") {
        const { error: resetError } = await supabase.auth.resetPasswordForEmail(
          email.trim(),
          {
            redirectTo: callbackUrl("/reset-password"),
          },
        );
        if (resetError) {
          setError(resetError.message);
        } else {
          setSent(
            "Check your inbox — if an account exists for that email, a password reset link is on its way.",
          );
        }
        return;
      }

      if (method === "magic") {
        await replaceDeviceSession();
        const { error: otpError } = await supabase.auth.signInWithOtp({
          email: email.trim(),
          options: {
            emailRedirectTo: callbackUrl(),
            data: name.trim() ? { full_name: name.trim() } : undefined,
          },
        });
        if (otpError) {
          setError(otpError.message);
        } else {
          setSent(
            "Check your inbox — your sign-in link is on its way. It may take a minute to arrive.",
          );
        }
        return;
      }

      if (intent === "signup") {
        if (password.length < 8) {
          setError("Use at least 8 characters for your password.");
          return;
        }
        await replaceDeviceSession();
        const { data, error: signUpError } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: {
            emailRedirectTo: callbackUrl(),
            data: name.trim() ? { full_name: name.trim() } : undefined,
          },
        });
        if (signUpError) {
          setError(signUpError.message);
        } else if (data.session) {
          window.location.assign(nextPath);
        } else {
          setSent(
            "Almost there — confirm your email address to finish creating your account.",
          );
        }
        return;
      }

      await replaceDeviceSession();
      const { error: signInError } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });
      if (signInError) {
        setError(
          signInError.message.toLowerCase().includes("invalid")
            ? "That email and password did not match. Try again or use a magic link."
            : signInError.message,
        );
      } else {
        window.location.assign(nextPath);
      }
    } catch {
      setError("Something went wrong. Please try again.");
    } finally {
      setPending(false);
    }
  };

  return (
    <div className="relative flex min-h-dvh flex-col bg-canvas lg:flex-row">
      <main className="flex flex-1 flex-col justify-center px-4 py-10 sm:px-10 lg:px-16">
        <div className="mx-auto w-full max-w-sm">
          <Logo href="/" />

          <div className="mt-10">
            <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-teal">
              {invite ? "You have been invited" : "Welcome back"}
            </p>
            <h1 className="mt-2 font-display text-[2.15rem] font-medium leading-[1.05] tracking-[-0.035em] text-deep">
              {invite
                ? "Join the house."
                : method === "reset"
                  ? "Reset your password."
                  : intent === "signup"
                    ? "Make a houseful."
                    : "Come on in."}
            </h1>
            <p className="mt-2 text-[12.5px] leading-6 text-muted">
              {method === "reset"
                ? "Enter your email address and we will send you a link to choose a new password."
                : invite
                  ? "Sign in or create an account, then you will join with your invite code."
                  : "Sign in to see what is on your plate and how the house is doing."}
            </p>
          </div>

          {signedIn && (
            <div className="mt-5 rounded-2xl border border-line bg-paper p-3.5">
              <p className="text-[11.5px] leading-5 text-muted">
                <span className="font-semibold text-deep">
                  Already signed in on this device
                </span>
                {signedIn.email
                  ? ` as ${signedIn.label} (${signedIn.email})`
                  : ` as ${signedIn.label}`}
                . Continue to Houseful, or sign in below with a different
                account.
              </p>
              <div className="mt-2.5 flex flex-wrap items-center gap-2">
                <Link
                  href={signedIn.continueHref}
                  className="inline-flex min-h-11 items-center justify-center rounded-xl bg-deep px-3.5 text-[12px] font-semibold text-white transition-colors hover:bg-[#223a3e] sm:min-h-9"
                >
                  Continue to Houseful
                </Link>
                <form action={signOutAction}>
                  <button
                    type="submit"
                    className="inline-flex min-h-11 items-center justify-center rounded-xl border border-line bg-paper px-3.5 text-[12px] font-semibold text-deep transition-colors hover:border-seaglass hover:bg-wash sm:min-h-9"
                  >
                    Sign out
                  </button>
                </form>
              </div>
            </div>
          )}

          {invite && (
            <div className="mt-5 flex items-center gap-2.5 rounded-xl border border-[#eadfc8] bg-[#f6f0e3] px-3.5 py-2.5 text-[11.5px] text-[#7c6744]">
              <Sparkles className="h-4 w-4 shrink-0" />
              <span>
                Invite code{" "}
                <strong className="font-mono tracking-[0.12em]">{invite}</strong>{" "}
                will be applied after you sign in.
              </span>
            </div>
          )}

          <div className="mt-6 grid grid-cols-2 rounded-2xl border border-line bg-paper p-1">
            <button
              type="button"
              onClick={() => {
                setIntent("signin");
                if (method === "reset") setMethod("password");
                setError(null);
                setSent(null);
              }}
              className={cn(
                "min-h-11 rounded-xl py-2.5 text-[13px] font-semibold transition-all",
                intent === "signin"
                  ? "bg-deep text-white"
                  : "text-muted hover:text-deep",
              )}
            >
              Sign in
            </button>
            <button
              type="button"
              onClick={() => {
                setIntent("signup");
                if (method === "reset") setMethod("password");
                setError(null);
                setSent(null);
              }}
              className={cn(
                "min-h-11 rounded-xl py-2.5 text-[13px] font-semibold transition-all",
                intent === "signup"
                  ? "bg-deep text-white"
                  : "text-muted hover:text-deep",
              )}
            >
              Create account
            </button>
          </div>

          <form onSubmit={handleSubmit} className="mt-5 space-y-4">
            {intent === "signup" && method === "password" && (
              <Field label="Your name" htmlFor="login-name" hint="Optional">
                <input
                  id="login-name"
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  maxLength={60}
                  placeholder="How should we greet you?"
                  className={inputClass}
                  autoComplete="name"
                />
              </Field>
            )}

            <Field label="Email" htmlFor="login-email">
              <input
                id="login-email"
                type="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                required
                placeholder="you@example.com"
                className={inputClass}
                autoComplete="email"
                aria-invalid={error ? true : undefined}
                aria-describedby={error ? "login-error" : undefined}
              />
            </Field>

            {method === "password" && (
              <div className="space-y-1.5">
                <Field
                  label="Password"
                  htmlFor="login-password"
                  hint={intent === "signup" ? "At least 8 characters" : undefined}
                >
                  <input
                    id="login-password"
                    type="password"
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    required
                    minLength={intent === "signup" ? 8 : undefined}
                    placeholder="••••••••"
                    className={inputClass}
                    autoComplete={
                      intent === "signup" ? "new-password" : "current-password"
                    }
                    aria-invalid={error ? true : undefined}
                    aria-describedby={error ? "login-error" : undefined}
                  />
                </Field>
                {intent === "signin" && (
                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={() => {
                        setMethod("reset");
                        setError(null);
                        setSent(null);
                      }}
                      className="inline-flex min-h-11 items-center px-1 text-[12px] font-medium text-teal transition-colors hover:text-deep sm:min-h-8"
                    >
                      Forgot password?
                    </button>
                  </div>
                )}
              </div>
            )}

            {error && (
              <p
                id="login-error"
                role="alert"
                className="rounded-xl bg-[#f7eae5] px-3.5 py-2.5 text-[13px] leading-5 text-[#98543f]"
              >
                {error}
              </p>
            )}

            {sent && (
              <p
                role="status"
                className="flex items-start gap-2 rounded-xl bg-[#e7f0ef] px-3.5 py-2.5 text-[12px] leading-5 text-[#3f6668]"
              >
                <Check className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                {sent}
              </p>
            )}

            <Button type="submit" size="lg" className="w-full" disabled={pending}>
              {pending ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <ArrowRight className="h-4 w-4" />
              )}
              {method === "reset"
                ? "Send reset link"
                : method === "magic"
                  ? "Email me a magic link"
                  : intent === "signup"
                    ? "Create my account"
                    : "Sign in"}
            </Button>
          </form>

          <div className="mt-4 flex flex-col items-center gap-2 text-[11.5px]">
            {method === "password" ? (
              <button
                type="button"
                onClick={() => {
                  setMethod("magic");
                  setError(null);
                  setSent(null);
                }}
                className="inline-flex min-h-11 items-center gap-1.5 px-1 text-[12.5px] font-medium text-teal transition-colors hover:text-deep sm:min-h-8"
              >
                <Mail className="h-3.5 w-3.5" aria-hidden="true" />
                Use a magic link instead
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setMethod("password");
                  setError(null);
                  setSent(null);
                }}
                className="inline-flex min-h-11 items-center gap-1.5 px-1 text-[12.5px] font-medium text-teal transition-colors hover:text-deep sm:min-h-8"
              >
                <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
                Use a password instead
              </button>
            )}
          </div>

          <p className="mt-8 text-center text-[11.5px] leading-5 text-muted">
            By continuing you agree to keep the house kind. No spam, ever.
          </p>
        </div>
      </main>

      <aside className="relative hidden flex-1 overflow-hidden bg-deep p-12 text-white lg:flex lg:flex-col lg:justify-between xl:p-16">
        <div
          className="pointer-events-none absolute -right-16 -top-10 h-80 w-80 rounded-full bg-seaglass/20 blur-3xl"
          aria-hidden="true"
        />
        <div
          className="pointer-events-none absolute -bottom-24 left-1/4 h-80 w-80 rounded-full bg-teal/30 blur-3xl"
          aria-hidden="true"
        />
        <div className="relative flex justify-end">
          <span className="rounded-full border border-white/15 px-3 py-1.5 text-[10px] font-semibold uppercase tracking-[0.18em] text-seaglass">
            houseful
          </span>
        </div>

        <div className="relative max-w-md">
          <h2 className="font-display text-[clamp(2.2rem,3vw,3.2rem)] font-medium leading-[1.03] tracking-[-0.04em] text-balance">
            A home runs on a hundred small things. Now everyone can see them.
          </h2>
          <p className="mt-4 text-[13px] leading-6 text-white/80">
            Houseful turns the everyday work into a shared list: who owns it,
            what it is worth, and how the work is really spread.
          </p>
        </div>

        <div className="relative grid gap-2.5 sm:grid-cols-2">
          {[
            { title: "Shared tasks", body: "Assign one or many people." },
            { title: "Fair share", body: "Load and points in the open." },
            { title: "Kids’ corner", body: "Chores with stars and play." },
            { title: "Your rules", body: "Admins set who can do what." },
          ].map((item) => (
            <div
              key={item.title}
              className="rounded-2xl border border-white/10 bg-white/5 p-3.5"
            >
              <p className="text-[11.5px] font-semibold">{item.title}</p>
              <p className="mt-1 text-[10.5px] leading-4 text-white/80">
                {item.body}
              </p>
            </div>
          ))}
        </div>
      </aside>
    </div>
  );
}
