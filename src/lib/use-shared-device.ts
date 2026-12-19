"use client";

import { useSyncExternalStore } from "react";

const STORAGE_KEY = "houseful:shared-device-mode";
const CHANGE_EVENT = "houseful:shared-device-change";

function subscribe(callback: () => void) {
  window.addEventListener("storage", callback);
  window.addEventListener(CHANGE_EVENT, callback);
  return () => {
    window.removeEventListener("storage", callback);
    window.removeEventListener(CHANGE_EVENT, callback);
  };
}

function getSnapshot() {
  try {
    return window.localStorage.getItem(STORAGE_KEY) === "on";
  } catch {
    return false;
  }
}

function getServerSnapshot() {
  return false;
}

/**
 * Device-specific "shared device" mode, stored in this browser/device's local
 * storage rather than on the household record. Turning it on makes checking
 * off a task ask who actually completed it.
 */
export function useSharedDeviceMode() {
  const enabled = useSyncExternalStore(
    subscribe,
    getSnapshot,
    getServerSnapshot,
  );

  const setEnabled = (value: boolean) => {
    try {
      if (value) window.localStorage.setItem(STORAGE_KEY, "on");
      else window.localStorage.removeItem(STORAGE_KEY);
    } catch {
      // Storage can be unavailable in private browsing; the toggle still
      // updates for this tab via the change event below.
    }
    window.dispatchEvent(new Event(CHANGE_EVENT));
  };

  return { enabled, setEnabled };
}
