"use client";

import { useEffect, useState } from "react";
import { useSharedDeviceMode } from "@/lib/use-shared-device";
import { firstName } from "@/lib/utils";

function timeOfDayGreeting() {
  const hour = new Date().getHours();
  if (hour < 12) return "Good morning";
  if (hour < 18) return "Good afternoon";
  return "Good evening";
}

/**
 * The server renders in its own timezone (often UTC on Vercel), so the first
 * paint uses a safe fallback and the browser corrects it to the viewer's local
 * clock immediately after hydration.
 */
export function LocalGreeting({
  name,
  fallback,
  sharedDevice = false,
}: {
  name: string;
  fallback: string;
  sharedDevice?: boolean;
}) {
  const [value, setValue] = useState(fallback);
  const { enabled: sharedDeviceMode } = useSharedDeviceMode(sharedDevice);
  const hideName = sharedDevice || sharedDeviceMode;

  useEffect(() => {
    const update = () => setValue(timeOfDayGreeting());
    update();
    const timer = window.setInterval(update, 60_000);
    return () => window.clearInterval(timer);
  }, []);

  return <>{hideName ? `${value}.` : `${value}, ${firstName(name)}.`}</>;
}
