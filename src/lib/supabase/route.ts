import { createServerClient, type CookieOptions } from "@supabase/ssr";
import type { NextRequest, NextResponse } from "next/server";
import { requestOriginFrom } from "@/lib/request-origin";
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
      // Only the access/refresh tokens need to live in cookies. Keeping the
      // user object out of the cookie keeps the session well under mobile
      // Safari's cookie-size limits; server auth uses getClaims()/getUser().
      encode: "tokens-only",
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
    request.headers.get("x-forwarded-host") ||
    request.headers.get("host") ||
    request.nextUrl.host;
  const fallbackProto = request.nextUrl.protocol.replace(/:$/, "") || "http";
  const origin = requestOriginFrom(
    host,
    request.headers.get("x-forwarded-proto"),
    fallbackProto,
  );
  return origin || request.nextUrl.origin;
}
