import { NextResponse, type NextRequest } from "next/server";
import { requestOrigin } from "@/lib/supabase/route";
import { isThemeChoice, THEME_COOKIE_KEY } from "@/lib/theme";

/**
 * Native form endpoint for the Appearance control. Saving the choice in a
 * device cookie lets the server render the right theme immediately and keeps
 * the control working on shared tablets even without client JavaScript.
 */
export async function POST(request: NextRequest) {
  const form = await request.formData();
  const theme = String(form.get("theme") ?? "");
  const origin = requestOrigin(request);
  const response = NextResponse.redirect(
    new URL("/app/settings", origin),
    303,
  );
  if (isThemeChoice(theme)) {
    response.cookies.set(THEME_COOKIE_KEY, theme, {
      path: "/",
      sameSite: "lax",
      httpOnly: false,
      maxAge: 400 * 24 * 60 * 60,
    });
  }
  return response;
}
