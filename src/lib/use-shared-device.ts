"use client";

import { useCallback, useSyncExternalStore } from "react";

const STORAGE_KEY = "houseful:shared-device-mode";
export const SHARED_DEVICE_COOKIE_KEY = "houseful_shared_device_mode";
const CHANGE_EVENT = "houseful:shared-device-change";

// In-memory fallback for browsers where localStorage and cookies are blocked.
let memoryEnabled = false;

function subscribe(callback: () => void) {
  window.addEventListener("storage", callback);
  window.addEventListener(CHANGE_EVENT, callback);
  return () => {
    window.removeEventListener("storage", callback);
    window.removeEventListener(CHANGE_EVENT, callback);
  };
}

function readCookie() {
  try {
    const entry = document.cookie
      .split(";")
      .map((part) => part.trim())
      .find((part) => part.startsWith(`${SHARED_DEVICE_COOKIE_KEY}=`));
    if (!entry) return null;
    return (
      decodeURIComponent(entry.slice(SHARED_DEVICE_COOKIE_KEY.length + 1)) ===
      "on"
    );
  } catch {
    return null;
  }
}

function readClientSnapshot(initialEnabled: boolean) {
  const cookieValue = readCookie();
  if (cookieValue !== null) {
    memoryEnabled = cookieValue;
    try {
      window.localStorage.setItem(STORAGE_KEY, cookieValue ? "on" : "off");
    } catch {
      // Storage may be unavailable; the cookie remains the source of truth.
    }
    return cookieValue;
  }

  try {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    if (stored === "on") {
      memoryEnabled = true;
      return true;
    }
    if (stored === "off") {
      memoryEnabled = false;
      return false;
    }
  } catch {
    // localStorage blocked; fall through to memory.
  }

  // If the server rendered from a cookie but client script cannot read cookies,
  // keep the server's value so hydration stays consistent.
  return memoryEnabled || initialEnabled;
}

export function writeSharedDevicePreference(value: boolean) {
  memoryEnabled = value;
  try {
    window.localStorage.setItem(STORAGE_KEY, value ? "on" : "off");
  } catch {
    // Storage can be unavailable in private browsing or with site data blocked.
  }
  try {
    document.cookie = `${SHARED_DEVICE_COOKIE_KEY}=${value ? "on" : "off"}; path=/; max-age=${60 * 60 * 24 * 365}; SameSite=Lax`;
  } catch {
    // Cookies blocked too; in-memory state still drives this visit.
  }
}

function writePreference(value: boolean) {
  writeSharedDevicePreference(value);
}

/**
 * Device-specific "shared device" mode, stored on this browser/device rather
 * than on the household record. Turning it on makes checking off a task ask
 * who actually completed it.
 */
export function useSharedDeviceMode(initialEnabled = false) {
  const getSnapshot = useCallback(
    () => readClientSnapshot(initialEnabled),
    [initialEnabled],
  );
  const getServerSnapshot = useCallback(
    () => initialEnabled,
    [initialEnabled],
  );
  const enabled = useSyncExternalStore(
    subscribe,
    getSnapshot,
    getServerSnapshot,
  );

  const setEnabled = (value: boolean) => {
    writePreference(value);
    window.dispatchEvent(new Event(CHANGE_EVENT));
  };

  return { enabled, setEnabled };
}
