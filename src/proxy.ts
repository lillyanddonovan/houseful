import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { isSupabaseConfigured, SUPABASE_KEY, SUPABASE_URL } from "@/lib/supabase/config";

export async function proxy(request: NextRequest) {
  const url = request.nextUrl;
  if (url.pathname === "/" && (url.searchParams.has("code") || url.searchParams.has("token_hash"))) {
    const callback = url.clone();
    callback.pathname = "/auth/callback";
    return NextResponse.redirect(callback);
  }

  if (!isSupabaseConfigured()) {
    return NextResponse.next({ request });
  }

  // Server Actions verify and refresh the session themselves in
  // getActionContext(), so skipping the duplicate Auth round trip here makes
  // every check-off faster. Full page loads still refresh in the proxy.
  if (request.method === "POST" && request.headers.has("next-action")) {
    return NextResponse.next({ request });
  }

  let response = NextResponse.next({ request });

  const supabase = createServerClient(SUPABASE_URL, SUPABASE_KEY, {
    cookies: {
      encode: "tokens-only",
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) => {
          request.cookies.set(name, value);
        });
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) => {
          response.cookies.set(name, value, options);
        });
      },
    },
  });

  // Refresh the session cookie if needed. This does not trust the cookie for
  // authorization: the app layout and every server action verify the user
  // themselves. Reading the existing session avoids a second Auth network
  // round trip on every page load when the token is still valid.
  await supabase.auth.getSession();

  return response;
}

export const config = {
  matcher: ["/", "/app/:path*", "/onboarding", "/login", "/reset-password", "/auth/:path*"],
};
