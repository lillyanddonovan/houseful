import { NextResponse, type NextRequest } from "next/server";
import { createRouteClient, requestOrigin } from "@/lib/supabase/route";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { safeNextPath } from "@/lib/utils";

function friendlySignInError(message: string) {
  return message.toLowerCase().includes("invalid")
    ? "That email and password did not match. Try again or use a magic link."
    : message;
}

export async function POST(request: NextRequest) {
  const form = await request.formData();
  const origin = requestOrigin(request);
  const intent = form.get("intent") === "signup" ? "signup" : "signin";
  const methodValue = String(form.get("method") ?? "password");
  const method =
    methodValue === "magic" || methodValue === "reset"
      ? methodValue
      : "password";
  const email = String(form.get("email") ?? "").trim();
  const password = String(form.get("password") ?? "");
  const name = String(form.get("name") ?? "").trim();
  const next = safeNextPath(String(form.get("next") ?? ""));

  const { supabase, apply } = createRouteClient(request);

  const loginUrl = (kind: "error" | "sent", message: string) => {
    const url = new URL("/login", origin);
    url.searchParams.set(kind, message);
    if (next !== "/app") url.searchParams.set("next", next);
    if (intent === "signup") url.searchParams.set("mode", "signup");
    if (method !== "password") url.searchParams.set("method", method);
    return url;
  };

  const redirectLogin = (kind: "error" | "sent", message: string) =>
    apply(NextResponse.redirect(loginUrl(kind, message), 303));

  const callbackUrl = (target: string) => {
    const url = new URL("/auth/callback", origin);
    url.searchParams.set("next", safeNextPath(target));
    return url.toString();
  };

  const redirectAfterSignIn = () => {
    const url = new URL("/auth/verify", origin);
    url.searchParams.set("next", next);
    return apply(NextResponse.redirect(url, 303));
  };

  if (!isSupabaseConfigured()) {
    return redirectLogin("error", "Supabase is not configured yet.");
  }
  if (!email) return redirectLogin("error", "Enter your email address.");

  try {
    if (method === "reset") {
      const { error } = await supabase.auth.resetPasswordForEmail(email, {
        redirectTo: callbackUrl("/reset-password"),
      });
      if (error) return redirectLogin("error", error.message);
      return redirectLogin(
        "sent",
        "Check your inbox — if an account exists for that email, a password reset link is on its way.",
      );
    }

    if (method === "magic") {
      const { error } = await supabase.auth.signInWithOtp({
        email,
        options: {
          emailRedirectTo: callbackUrl(next),
          data: name ? { full_name: name } : undefined,
        },
      });
      if (error) return redirectLogin("error", error.message);
      return redirectLogin(
        "sent",
        "Check your inbox — your sign-in link is on its way. It may take a minute to arrive.",
      );
    }

    if (intent === "signup") {
      if (password.length < 8) {
        return redirectLogin(
          "error",
          "Use at least 8 characters for your password.",
        );
      }
      const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: {
          emailRedirectTo: callbackUrl(next),
          data: name ? { full_name: name } : undefined,
        },
      });
      if (error) return redirectLogin("error", error.message);
      if (data.session) return redirectAfterSignIn();
      return redirectLogin(
        "sent",
        "Almost there — confirm your email address to finish creating your account.",
      );
    }

    if (!password) {
      return redirectLogin("error", "Enter your password.");
    }
    const { data, error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });
    if (error) {
      return redirectLogin("error", friendlySignInError(error.message));
    }
    if (!data.session) {
      return redirectLogin(
        "error",
        "We could not start your session. Please try again.",
      );
    }
    return redirectAfterSignIn();
  } catch {
    return redirectLogin("error", "Something went wrong. Please try again.");
  }
}
