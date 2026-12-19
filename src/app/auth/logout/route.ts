import { NextResponse, type NextRequest } from "next/server";
import { createRouteClient, requestOrigin } from "@/lib/supabase/route";

export async function POST(request: NextRequest) {
  const { supabase, apply } = createRouteClient(request);
  try {
    await supabase.auth.signOut({ scope: "local" });
  } catch {
    // The redirect still clears the page; any captured cookie removals apply.
  }
  const url = new URL("/login", requestOrigin(request));
  return apply(NextResponse.redirect(url, 303));
}
