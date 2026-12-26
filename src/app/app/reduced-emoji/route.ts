import { NextResponse, type NextRequest } from "next/server";
import { REDUCE_EMOJI_COOKIE_KEY } from "@/lib/emoji-preference";
import { requestOrigin } from "@/lib/supabase/route";

/**
 * Device-local "Reduce emojis" display switch. Stored in a first-party cookie
 * so the server renders the right state on the next page load.
 */
export async function POST(request: NextRequest) {
  const form = await request.formData();
  const enabled = form.get("enabled") === "on";
  const sectionRaw = String(form.get("section") ?? "");
  const section =
    sectionRaw === "household" || sectionRaw === "fairness"
      ? sectionRaw
      : "you";
  const response = NextResponse.redirect(
    new URL(`/app/settings?section=${section}`, requestOrigin(request)),
    303,
  );
  response.cookies.set(REDUCE_EMOJI_COOKIE_KEY, enabled ? "on" : "off", {
    path: "/",
    sameSite: "lax",
    httpOnly: false,
    maxAge: 400 * 24 * 60 * 60,
  });
  return response;
}
