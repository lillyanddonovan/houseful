import type { EmailOtpType } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";
import { createRouteClient, requestOrigin } from "@/lib/supabase/route";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { safeNextPath } from "@/lib/utils";

export async function GET(request: NextRequest) {
  const url = new URL(request.url);
  const origin = requestOrigin(request);
  const code = url.searchParams.get("code");
  const tokenHash = url.searchParams.get("token_hash");
  const type = url.searchParams.get("type") as EmailOtpType | null;
  const next = safeNextPath(url.searchParams.get("next"));
  const errorDescription =
    url.searchParams.get("error_description") ??
    url.searchParams.get("error");

  if (errorDescription) {
    const failed = new URL("/login", origin);
    failed.searchParams.set("error", errorDescription);
    return NextResponse.redirect(failed);
  }

  if (isSupabaseConfigured()) {
    const { supabase, apply } = createRouteClient(request);
    const verified = new URL("/auth/verify", origin);
    verified.searchParams.set("next", next);

    if (code) {
      const { error } = await supabase.auth.exchangeCodeForSession(code);
      if (!error) return apply(NextResponse.redirect(verified, 303));
    } else if (tokenHash && type) {
      const { error } = await supabase.auth.verifyOtp({
        type,
        token_hash: tokenHash,
      });
      if (!error) return apply(NextResponse.redirect(verified, 303));
    }
  }

  const failed = new URL("/login", origin);
  failed.searchParams.set(
    "error",
    "We could not finish signing you in. Please try again.",
  );
  return NextResponse.redirect(failed);
}
