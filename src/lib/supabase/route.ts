import { createServerClient, type CookieOptions } from "@supabase/ssr";
import type { NextRequest, NextResponse } from "next/server";
import { SUPABASE_KEY, SUPABASE_URL } from "@/lib/supabase/config";

type CookieWrite = {
  name: string;
  value: string;
  options: CookieOptions;
};

/**
 * Supabase client for Route Handlers that collects auth cookie writes and
 * applies them directly to the final response (including redirects). This is
 * the most compatible path for mobile browsers and works without JavaScript.
 */
export function createRouteClient(request: NextRequest) {
  const writes: CookieWrite[] = [];
  const responseHeaders: Record<string, string> = {};

  const supabase = createServerClient(SUPABASE_URL, SUPABASE_KEY, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet, headers) {
        cookiesToSet.forEach((cookie) => writes.push(cookie));
        Object.assign(responseHeaders, headers);
      },
    },
  });

  const apply = (response: NextResponse) => {
    writes.forEach(({ name, value, options }) => {
      response.cookies.set(name, value, options);
    });
    Object.entries(responseHeaders).forEach(([key, value]) => {
      response.headers.set(key, value);
    });
    return response;
  };

  return { supabase, apply };
}

export function requestOrigin(request: NextRequest) {
  const host =
    request.headers.get("x-forwarded-host")?.split(",")[0]?.trim() ||
    request.headers.get("host")?.split(",")[0]?.trim();
  if (!host) return request.nextUrl.origin;
  const forwardedProto = request.headers
    .get("x-forwarded-proto")
    ?.split(",")[0]
    ?.trim();
  const protocol =
    forwardedProto ||
    (host.startsWith("localhost") || host.startsWith("127.")
      ? "http"
      : "https");
  return `${protocol}://${host}`;
}
