import { revalidatePath } from "next/cache";
import { NextResponse, type NextRequest } from "next/server";
import { verifyUser } from "@/lib/auth";
import { isPlanWindow } from "@/lib/plan-window";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createRouteClient, requestOrigin } from "@/lib/supabase/route";

/**
 * Native form endpoint for the "I have Xm" time budget. Keeping this as a route
 * handler means it works on shared tablets even before/without client script,
 * and every household member can change the shared plan window.
 */
export async function POST(request: NextRequest) {
  const origin = requestOrigin(request);
  const home = new URL("/app", origin);
  if (!isSupabaseConfigured()) return NextResponse.redirect(home, 303);

  const form = await request.formData();
  const minutes = Number(form.get("minutes"));
  if (!isPlanWindow(minutes)) return NextResponse.redirect(home, 303);

  const { supabase, apply } = createRouteClient(request);
  const user = await verifyUser(supabase);
  if (!user) {
    return NextResponse.redirect(new URL("/login", origin), 303);
  }

  const { error } = await supabase.rpc("set_plan_minutes", {
    p_minutes: minutes,
  });
  if (!error) revalidatePath("/app", "layout");
  return apply(NextResponse.redirect(home, 303));
}
