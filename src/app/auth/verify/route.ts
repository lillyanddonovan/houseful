import { NextResponse, type NextRequest } from "next/server";
import { verifyUser } from "@/lib/auth";
import { createRouteClient, requestOrigin } from "@/lib/supabase/route";
import { safeNextPath } from "@/lib/utils";

export async function GET(request: NextRequest) {
  const url = new URL(request.url);
  const next = safeNextPath(url.searchParams.get("next"));
  const origin = requestOrigin(request);
  const hasAuthCookie = request.cookies
    .getAll()
    .some(
      ({ name }) => name.startsWith("sb-") && name.includes("-auth-token"),
    );

  if (!hasAuthCookie) {
    const failed = new URL("/login", origin);
    failed.searchParams.set(
      "error",
      "Safari did not keep the sign-in cookie on this device. Allow cookies for this site in Settings → Safari and try again.",
    );
    return NextResponse.redirect(failed, 303);
  }

  const { supabase } = createRouteClient(request);
  const user = await verifyUser(supabase);
  if (!user) {
    const failed = new URL("/login", origin);
    failed.searchParams.set(
      "error",
      "We could not verify your session. Please try signing in again.",
    );
    return NextResponse.redirect(failed, 303);
  }

  return NextResponse.redirect(new URL(next, origin), 303);
}
