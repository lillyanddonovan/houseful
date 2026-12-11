"use client";

import { useEffect, useState } from "react";
import { WifiOff } from "lucide-react";

/**
 * A calm, honest offline signal. The page you already have stays readable; this
 * just explains why a refresh or a new tab might not have fresh data.
 */
export function OfflineBanner() {
  const [offline, setOffline] = useState(false);

  useEffect(() => {
    const sync = () => setOffline(!navigator.onLine);
    sync();
    window.addEventListener("online", sync);
    window.addEventListener("offline", sync);
    return () => {
      window.removeEventListener("online", sync);
      window.removeEventListener("offline", sync);
    };
  }, []);

  if (!offline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="border-b border-[#e6dcc6] bg-[#f6f0e3]"
    >
      <p className="mx-auto flex w-full max-w-6xl items-center gap-2 px-4 py-2 text-[11px] text-[#7c6744] sm:px-6 lg:px-9">
        <WifiOff className="h-3.5 w-3.5 shrink-0" />
        <span>
          <strong className="font-semibold">You&rsquo;re offline.</strong> What is
          already on screen is still readable, but new changes won’t save until
          you reconnect.
        </span>
      </p>
    </div>
  );
}
