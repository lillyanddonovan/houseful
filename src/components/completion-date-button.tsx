"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Loader2,
} from "lucide-react";
import { monthDays, monthStart, moveMonth } from "@/lib/calendar-grid";
import { addDateKeyDays, todayKeyInTimeZone } from "@/lib/time-zone";
import {
  addDays,
  cn,
  formatDate,
  formatWeekday,
  parseDateOnly,
  startOfWeek,
  toDateKey,
} from "@/lib/utils";

/**
 * Compact calendar popover for logging a completion on today or an earlier
 * day. Future days stay disabled so a completion cannot be pre-dated.
 */
export function CompletionDateButton({
  taskTitle,
  onSelect,
  disabled = false,
  busy = false,
  align = "right",
  timeZone,
  className,
}: {
  taskTitle: string;
  onSelect: (dateKey: string) => void;
  disabled?: boolean;
  busy?: boolean;
  align?: "left" | "right";
  timeZone?: string | null;
  className?: string;
}) {
  const panelId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [viewMonth, setViewMonth] = useState(() => monthStart(new Date()));
  const today = todayKeyInTimeZone(new Date(), timeZone);
  const days = useMemo(() => monthDays(viewMonth), [viewMonth]);
  const weekdays = useMemo(() => {
    const weekStart = startOfWeek(viewMonth);
    return Array.from({ length: 7 }, (_, index) =>
      formatWeekday(addDays(weekStart, index)),
    );
  }, [viewMonth]);

  useEffect(() => {
    if (!open) return;
    const closeOnOutside = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        setOpen(false);
      }
    };
    document.addEventListener("pointerdown", closeOnOutside);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("pointerdown", closeOnOutside);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [open]);

  const toggle = () => {
    if (!open) setViewMonth(monthStart(parseDateOnly(today)));
    setOpen((current) => !current);
  };

  const choose = (key: string) => {
    if (key > today) return;
    setOpen(false);
    onSelect(key);
  };

  return (
    <div ref={rootRef} className="relative shrink-0">
      <button
        type="button"
        onClick={toggle}
        disabled={disabled || busy}
        aria-label={`Log ${taskTitle} for a previous day`}
        title="Log for a previous day"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        className={cn(
          "flex shrink-0 items-center justify-center rounded-full transition-colors disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal",
          className,
        )}
      >
        {busy ? (
          <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
        ) : (
          <CalendarDays className="h-3.5 w-3.5" aria-hidden="true" />
        )}
      </button>

      {open && (
        <div
          id={panelId}
          role="dialog"
          aria-label={`Choose the day ${taskTitle} was completed`}
          className={cn(
            "absolute top-full z-40 mt-2 w-[272px] max-w-[calc(100vw-2rem)] rounded-2xl border border-line bg-paper p-3 text-left shadow-lift",
            align === "right" ? "right-0" : "left-0",
          )}
        >
          <p className="text-[10.5px] font-semibold uppercase tracking-[0.12em] text-muted">
            Completed on
          </p>
          <p className="mt-0.5 truncate text-[11.5px] font-medium text-deep">
            {taskTitle}
          </p>

          <div className="mt-2 flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setViewMonth((month) => moveMonth(month, -1))}
              aria-label="Previous month"
              className="flex h-9 w-9 items-center justify-center rounded-xl border border-line bg-paper text-muted transition-colors hover:border-seaglass hover:bg-wash hover:text-deep focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal"
            >
              <ChevronLeft className="h-4 w-4" aria-hidden="true" />
            </button>
            <p aria-live="polite" className="text-[12px] font-semibold text-deep">
              {new Intl.DateTimeFormat("en-GB", {
                month: "long",
                year: "numeric",
              }).format(viewMonth)}
            </p>
            <button
              type="button"
              onClick={() => setViewMonth((month) => moveMonth(month, 1))}
              aria-label="Next month"
              disabled={toDateKey(moveMonth(viewMonth, 1)).slice(0, 7) > today.slice(0, 7)}
              className="flex h-9 w-9 items-center justify-center rounded-xl border border-line bg-paper text-muted transition-colors hover:border-seaglass hover:bg-wash hover:text-deep focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal disabled:pointer-events-none disabled:opacity-40"
            >
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          <div
            className="mt-2 grid grid-cols-7 gap-1 text-center text-[10px] font-semibold uppercase tracking-[0.08em] text-muted"
            aria-hidden="true"
          >
            {weekdays.map((day, index) => (
              <span key={`${day}-${index}`} className="py-1">
                {day}
              </span>
            ))}
          </div>

          <div className="mt-1 grid grid-cols-7 gap-1">
            {days.map((day) => {
              const key = toDateKey(day);
              const future = key > today;
              const isToday = key === today;
              const inMonth = day.getMonth() === viewMonth.getMonth();
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => choose(key)}
                  disabled={future}
                  aria-label={formatDate(key, {
                    weekday: "long",
                    day: "numeric",
                    month: "long",
                    year: "numeric",
                  })}
                  className={cn(
                    "flex h-9 items-center justify-center rounded-xl text-[12px] font-semibold tabular-nums transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal",
                    future
                      ? "cursor-not-allowed text-muted/40"
                      : isToday
                        ? "border border-teal bg-paper text-deep hover:bg-wash"
                        : inMonth
                          ? "text-deep hover:bg-wash"
                          : "text-muted hover:bg-wash",
                  )}
                >
                  {day.getDate()}
                </button>
              );
            })}
          </div>

          <div className="mt-2 flex items-center justify-between gap-2 border-t border-line/70 pt-2">
            <button
              type="button"
              onClick={() => choose(addDateKeyDays(today, -1))}
              className="min-h-9 rounded-lg px-2.5 text-[11px] font-semibold text-teal transition-colors hover:bg-wash hover:text-deep focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal"
            >
              Yesterday
            </button>
            <button
              type="button"
              onClick={() => choose(today)}
              className="min-h-9 rounded-lg px-2.5 text-[11px] font-semibold text-teal transition-colors hover:bg-wash hover:text-deep focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal"
            >
              Today
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
