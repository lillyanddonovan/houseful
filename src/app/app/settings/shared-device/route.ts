import { NextResponse, type NextRequest } from "next/server";
import { requestOrigin } from "@/lib/supabase/route";

const COOKIE_KEY = "houseful_shared_device_mode";

/**
 * Device-local Shared device toggle. Saving it as a first-party cookie on this
 * browser/device means the setting works with or without client JavaScript and
 * is never stored on the household record.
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
  response.cookies.set(COOKIE_KEY, enabled ? "on" : "off", {
    path: "/",
    sameSite: "lax",
    httpOnly: false,
    maxAge: 400 * 24 * 60 * 60,
  });
  return response;
}
