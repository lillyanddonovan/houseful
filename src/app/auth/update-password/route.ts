import { NextResponse, type NextRequest } from "next/server";
import { createRouteClient, requestOrigin } from "@/lib/supabase/route";
import { isSupabaseConfigured } from "@/lib/supabase/config";

export async function POST(request: NextRequest) {
  const origin = requestOrigin(request);
  const form = await request.formData();
  const password = String(form.get("password") ?? "");
  const confirm = String(form.get("confirmPassword") ?? "");

  const fail = (message: string) => {
    const url = new URL("/reset-password", origin);
    url.searchParams.set("error", message);
    return NextResponse.redirect(url, 303);
  };

  if (!isSupabaseConfigured()) return fail("Supabase is not configured yet.");
  if (password.length < 8) {
    return fail("Use at least 8 characters for your new password.");
  }
  if (password !== confirm) return fail("The two passwords do not match.");

  try {
    const { supabase, apply } = createRouteClient(request);
    const { error } = await supabase.auth.updateUser({ password });
    if (error) return fail(error.message);
    const verified = new URL("/auth/verify", origin);
    verified.searchParams.set("next", "/app");
    return apply(NextResponse.redirect(verified, 303));
  } catch {
    return fail("Could not update your password. Please try again.");
  }
}
