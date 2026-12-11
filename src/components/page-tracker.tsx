"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { trackPageViewAction } from "@/app/actions/analytics";
import type { PageViewEvent } from "@/lib/analytics";

/**
 * Fires one page-view event per tab per browser session. It lives in client
 * components so navigation feels instant, while the actual write happens in a
 * server action through the signed-in Supabase client.
 */
export function PageTracker({ event }: { event: PageViewEvent }) {
  const pathname = usePathname();

  useEffect(() => {
    const day = new Date().toISOString().slice(0, 10);
    const key = `houseful:event:${event}:${pathname}:${day}`;

    try {
      if (window.sessionStorage.getItem(key)) return;
      window.sessionStorage.setItem(key, "1");
    } catch {
      // Private mode can block storage. A duplicate event is harmless.
    }

    void trackPageViewAction(event).catch(() => {
      // Page-view tracking must never surface an error to the household.
    });
  }, [event, pathname]);

  return null;
}
