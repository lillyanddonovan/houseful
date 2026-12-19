"use client";

import {
  useCallback,
  useEffect,
  useSyncExternalStore,
  type KeyboardEvent as ReactKeyboardEvent,
} from "react";
import { Check, Monitor, Moon, Sun } from "lucide-react";
import {
  THEME_CHOICES,
  THEME_COOKIE_KEY,
  THEME_STORAGE_KEY,
  type ThemeChoice,
} from "@/lib/theme";
import { cn } from "@/lib/utils";

const CHOICE_EVENT = "houseful-theme-change";

/**
 * Some browsers refuse localStorage (private windows, embedded webviews, site
 * data blockers). Keep the choice in memory for the rest of this visit so the
 * selected option does not spring back to "System" after it is clicked.
 */
let sessionChoice: ThemeChoice | null = null;

function rememberChoice(next: ThemeChoice | null) {
  sessionChoice = next;
}

const META: Record<
  ThemeChoice,
  { label: string; hint: string; icon: typeof Sun }
> = {
  light: { label: "Light", hint: "Always bright", icon: Sun },
  dark: { label: "Dark", hint: "Easy on the eyes", icon: Moon },
  system: { label: "System", hint: "Follow this device", icon: Monitor },
};

function applyTheme(choice: ThemeChoice) {
  const dark =
    choice === "dark" ||
    (choice === "system" &&
      window.matchMedia("(prefers-color-scheme: dark)").matches);
  const root = document.documentElement;
  root.setAttribute("data-theme", dark ? "dark" : "light");
  root.style.colorScheme = dark ? "dark" : "light";
}

function readChoice(fallback: ThemeChoice = "system"): ThemeChoice {
  if (sessionChoice) return sessionChoice;
  try {
    const value = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (value === "light" || value === "dark" || value === "system") {
      return value;
    }
  } catch {
    // Storage can be blocked; fall through to the server/in-memory choice.
  }
  return fallback;
}

function subscribe(onChange: () => void) {
  const onStorage = () => {
    // Another tab changed the saved choice; let storage become the source of
    // truth again.
    rememberChoice(null);
    onChange();
  };
  window.addEventListener("storage", onStorage);
  window.addEventListener(CHOICE_EVENT, onChange);
  return () => {
    window.removeEventListener("storage", onStorage);
    window.removeEventListener(CHOICE_EVENT, onChange);
  };
}

export function ThemeControl({
  initialChoice = "system",
}: {
  initialChoice?: ThemeChoice;
}) {
  const getSnapshot = useCallback(
    () => readChoice(initialChoice),
    [initialChoice],
  );
  const getServerSnapshot = useCallback(() => initialChoice, [initialChoice]);
  const choice = useSyncExternalStore(
    subscribe,
    getSnapshot,
    getServerSnapshot,
  );

  // Keep the document in sync with the stored choice (and the OS while on
  // "system"), while the choice itself stays the single source of truth.
  useEffect(() => {
    applyTheme(choice);
  }, [choice]);

  useEffect(() => {
    if (choice !== "system") return;
    const query = window.matchMedia("(prefers-color-scheme: dark)");
    const onChange = () => applyTheme("system");
    query.addEventListener("change", onChange);
    return () => query.removeEventListener("change", onChange);
  }, [choice]);

  const choose = (next: ThemeChoice) => {
    rememberChoice(next);
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, next);
    } catch {
      // The in-memory choice still applies for the rest of this visit.
    }
    try {
      // eslint-disable-next-line react-hooks/immutability
      document.cookie = `${THEME_COOKIE_KEY}=${next}; path=/; max-age=${400 * 24 * 60 * 60}; SameSite=Lax`;
    } catch {
      // The in-memory choice still applies for the rest of this visit.
    }
    applyTheme(next);
    window.dispatchEvent(new Event(CHOICE_EVENT));
  };

  const onThemeKeyDown = (event: ReactKeyboardEvent<HTMLFormElement>) => {
    const keys = [
      "ArrowRight",
      "ArrowDown",
      "ArrowLeft",
      "ArrowUp",
      "Home",
      "End",
    ];
    if (!keys.includes(event.key)) return;
    const buttons = Array.from(
      event.currentTarget.querySelectorAll<HTMLButtonElement>(
        'button[name="theme"]',
      ),
    );
    if (buttons.length === 0) return;
    const focusedIndex = buttons.findIndex(
      (button) => button === document.activeElement,
    );
    const currentIndex = THEME_CHOICES.indexOf(choice);
    const from = focusedIndex >= 0 ? focusedIndex : Math.max(0, currentIndex);
    let nextIndex = from;
    if (event.key === "ArrowRight" || event.key === "ArrowDown") {
      nextIndex = (from + 1) % buttons.length;
    } else if (event.key === "ArrowLeft" || event.key === "ArrowUp") {
      nextIndex = (from - 1 + buttons.length) % buttons.length;
    } else if (event.key === "Home") {
      nextIndex = 0;
    } else if (event.key === "End") {
      nextIndex = buttons.length - 1;
    }
    event.preventDefault();
    const next = THEME_CHOICES[nextIndex];
    if (next) choose(next);
    buttons[nextIndex]?.focus();
  };

  return (
    <div>
      <form
        action="/app/theme"
        method="post"
        role="radiogroup"
        aria-label="Colour theme"
        className="grid grid-cols-3 gap-1.5"
        onKeyDown={onThemeKeyDown}
      >
        {THEME_CHOICES.map((option) => {
          const { label, hint, icon: Icon } = META[option];
          const active = choice === option;
          return (
            <button
              key={option}
              type="submit"
              name="theme"
              value={option}
              role="radio"
              aria-checked={active}
              onClick={(event) => {
                event.preventDefault();
                choose(option);
              }}
              className={cn(
                "relative flex flex-col items-center gap-1.5 rounded-xl border px-2 py-3 text-center transition-all",
                active
                  ? "border-strong bg-strong text-white shadow-soft"
                  : "border-line bg-paper text-deep hover:border-seaglass hover:bg-wash",
              )}
            >
              <Icon
                className={cn("h-4 w-4", active ? "text-seaglass" : "text-teal")}
                strokeWidth={1.8}
                aria-hidden="true"
              />
              <span className="text-[11.5px] font-semibold leading-none">
                {label}
              </span>
              <span
                className={cn(
                  "text-[10px] leading-none",
                  active ? "text-white/80" : "text-muted",
                )}
              >
                {hint}
              </span>
              {active && (
                <span className="absolute right-1.5 top-1.5 flex h-3.5 w-3.5 items-center justify-center rounded-full bg-white text-strong">
                  <Check className="h-2.5 w-2.5" strokeWidth={3} />
                </span>
              )}
            </button>
          );
        })}
      </form>
      <p className="mt-2 text-[11px] leading-4 text-muted">
        Saved on this device, so Houseful opens the same way next time.
      </p>
    </div>
  );
}
