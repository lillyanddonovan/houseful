import { cache } from "react";
import { cookies, headers } from "next/headers";
import { TIME_ZONE_COOKIE_KEY, isValidTimeZone } from "@/lib/time-zone";

/**
 * The viewer's IANA timezone for server rendering and completion bucketing.
 * Prefer the browser-synced cookie; fall back to Vercel's request timezone
 * header and finally the server clock when neither is available.
 */
export const getViewerTimeZone = cache(
  async (): Promise<string | undefined> => {
    try {
      const cookieStore = await cookies();
      const fromCookie = cookieStore.get(TIME_ZONE_COOKIE_KEY)?.value;
      if (fromCookie) {
        const decoded = decodeURIComponent(fromCookie);
        if (isValidTimeZone(decoded)) return decoded;
      }
    } catch {
      // Cookies may be unavailable outside a request.
    }
    try {
      const headerList = await headers();
      const fromHeader = headerList.get("x-vercel-ip-timezone")?.trim();
      if (fromHeader && isValidTimeZone(fromHeader)) return fromHeader;
    } catch {
      // Headers may be unavailable outside a request.
    }
    return undefined;
  },
);
