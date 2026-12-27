"use client";

import { useEffect } from "react";
import { TIME_ZONE_COOKIE_KEY } from "@/lib/time-zone";

/**
 * Keeps server-rendered date grouping aligned with the browser's timezone.
 * The cookie is read by getViewerTimeZone() on the next request.
 */
export function TimeZoneSync() {
  useEffect(() => {
    try {
      const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
      if (!zone) return;
      const encoded = encodeURIComponent(zone);
      const alreadySet = document.cookie
        .split(";")
        .map((part) => part.trim())
        .some((part) => part === `${TIME_ZONE_COOKIE_KEY}=${encoded}`);
      if (alreadySet) return;
      document.cookie = `${TIME_ZONE_COOKIE_KEY}=${encoded}; path=/; max-age=${60 * 60 * 24 * 365}; SameSite=Lax`;
    } catch {
      // Timezone sync is best-effort.
    }
  }, []);

  return null;
}
