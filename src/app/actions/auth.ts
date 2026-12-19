"use server";

import { headers } from "next/headers";
import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { safeNextPath } from "@/lib/utils";

export type AuthActionResult =
  | { status: "signed-in" }
  | { status: "sent"; message: string }
  | { status: "error"; message: string };

async function requestOrigin() {
  const store = await headers();
  const host =
    store.get("x-forwarded-host")?.split(",")[0]?.trim() ||
    store.get("host")?.split(",")[0]?.trim();
  if (!host) return "";
  const forwardedProto = store.get("x-forwarded-proto")?.split(",")[0]?.trim();
  const protocol =
    forwardedProto ||
    (host.startsWith("localhost") || host.startsWith("127.") ? "http" : "https");
  return `${protocol}://${host}`;
}

async function authCallbackUrl(target: string) {
  const origin = await requestOrigin();
  const path = safeNextPath(target);
  if (!origin) return `/auth/callback?next=${encodeURIComponent(path)}`;
  const url = new URL("/auth/callback", origin);
  url.searchParams.set("next", path);
  return url.toString();
}

function friendlySignInError(message: string) {
  return message.toLowerCase().includes("invalid")
    ? "That email and password did not match. Try again or use a magic link."
    : message;
}

/**
 * Password sign-in runs on the server so the session cookies are written as
 * HTTP Set-Cookie headers on the action response. Browser-side document.cookie
 * writes for the chunked Supabase session can be dropped by Safari on iPad,
 * which left the next /app navigation without a session and bounced back to a
 * blank login form. Server actions avoid that client cookie path entirely.
 */
export async function signInAction(input: {
  email: string;
  password: string;
}): Promise<AuthActionResult> {
  if (!isSupabaseConfigured()) {
    return { status: "error", message: "Supabase is not configured yet." };
  }
  const email = input.email.trim();
  if (!email) return { status: "error", message: "Enter your email address." };
  if (!input.password) {
    return { status: "error", message: "Enter your password." };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithPassword({
    email,
    password: input.password,
  });
  if (error) {
    return { status: "error", message: friendlySignInError(error.message) };
  }
  if (!data.session) {
    return {
      status: "error",
      message: "We could not start your session. Please try again.",
    };
  }
  return { status: "signed-in" };
}

export async function signUpAction(input: {
  email: string;
  password: string;
  name?: string;
  next: string;
}): Promise<AuthActionResult> {
  if (!isSupabaseConfigured()) {
    return { status: "error", message: "Supabase is not configured yet." };
  }
  const email = input.email.trim();
  if (!email) return { status: "error", message: "Enter your email address." };
  if (input.password.length < 8) {
    return {
      status: "error",
      message: "Use at least 8 characters for your password.",
    };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    email,
    password: input.password,
    options: {
      emailRedirectTo: await authCallbackUrl(input.next),
      data: input.name?.trim() ? { full_name: input.name.trim() } : undefined,
    },
  });
  if (error) return { status: "error", message: error.message };
  if (data.session) return { status: "signed-in" };
  return {
    status: "sent",
    message:
      "Almost there — confirm your email address to finish creating your account.",
  };
}

export async function sendMagicLinkAction(input: {
  email: string;
  name?: string;
  next: string;
}): Promise<AuthActionResult> {
  if (!isSupabaseConfigured()) {
    return { status: "error", message: "Supabase is not configured yet." };
  }
  const email = input.email.trim();
  if (!email) return { status: "error", message: "Enter your email address." };

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithOtp({
    email,
    options: {
      emailRedirectTo: await authCallbackUrl(input.next),
      data: input.name?.trim() ? { full_name: input.name.trim() } : undefined,
    },
  });
  if (error) return { status: "error", message: error.message };
  return {
    status: "sent",
    message:
      "Check your inbox — your sign-in link is on its way. It may take a minute to arrive.",
  };
}

export async function requestPasswordResetAction(input: {
  email: string;
}): Promise<AuthActionResult> {
  if (!isSupabaseConfigured()) {
    return { status: "error", message: "Supabase is not configured yet." };
  }
  const email = input.email.trim();
  if (!email) return { status: "error", message: "Enter your email address." };

  const supabase = await createClient();
  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: await authCallbackUrl("/reset-password"),
  });
  if (error) return { status: "error", message: error.message };
  return {
    status: "sent",
    message:
      "Check your inbox — if an account exists for that email, a password reset link is on its way.",
  };
}
