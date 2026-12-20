"use client";

import { useId, useState } from "react";
import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";
import {
  addDays,
  cn,
  formatDate,
  formatWeekday,
  parseDateOnly,
  startOfWeek,
  toDateKey,
  todayKey,
} from "@/lib/utils";

function monthStart(date: Date) {
  return new Date(date.getFullYear(), date.getMonth(), 1, 12, 0, 0, 0);
}

function moveMonth(date: Date, delta: number) {
  return new Date(date.getFullYear(), date.getMonth() + delta, 1, 12, 0, 0, 0);
}

function monthDays(month: Date) {
  const start = startOfWeek(month);
  const monthIndex = month.getMonth();
  const days: Date[] = [];
  let cursor = addDays(start, 0);
  for (let index = 0; index < 42; index += 1) {
    days.push(cursor);
    cursor = addDays(cursor, 1);
  }
  // Drop trailing all-next-month weeks so short months stay compact.
  let count = 42;
  while (
    count > 28 &&
    days
      .slice(count - 7, count)
      .every((day) => day.getMonth() !== monthIndex)
  ) {
    count -= 7;
  }
  return days.slice(0, count);
}

/**
 * Palette-matched calendar for choosing a date without relying on the
 * browser's native date popup (which can introduce its own accent colours).
 * Weeks run Sunday to Saturday, matching the rest of the app.
 */
export function DatePicker({
  id,
  name,
  value,
  onChange,
  placeholder = "Choose a date",
}: {
  id: string;
  name: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
}) {
  const panelId = useId();
  const [open, setOpen] = useState(false);
  const [viewMonth, setViewMonth] = useState(() =>
    monthStart(value ? parseDateOnly(value) : new Date()),
  );
  const today = todayKey();
  const days = monthDays(viewMonth);
  const weekStart = startOfWeek(viewMonth);
  const weekdays = Array.from({ length: 7 }, (_, index) =>
    formatWeekday(addDays(weekStart, index)),
  );

  const toggle = () => {
    if (!open) {
      setViewMonth(monthStart(value ? parseDateOnly(value) : new Date()));
    }
    setOpen((current) => !current);
  };

  const choose = (key: string) => {
    onChange(key);
    setOpen(false);
  };

  return (
    <div className="relative">
      <input type="hidden" name={name} value={value} />
      <button
        type="button"
        id={id}
        onClick={toggle}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={panelId}
        className={cn(
          "flex h-11 w-full items-center justify-start gap-2 rounded-control border border-line bg-paper px-3.5 text-left text-sm transition-colors hover:border-seaglass focus:border-teal focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal focus-visible:ring-offset-2 focus-visible:ring-offset-paper",
          value ? "text-deep" : "text-muted",
        )}
      >
        <CalendarDays className="h-4 w-4 shrink-0 text-muted" aria-hidden="true" />
        <span className="min-w-0 flex-1 truncate">
          {value
            ? formatDate(value, {
                weekday: "short",
                day: "numeric",
                month: "short",
                year: "numeric",
              })
            : placeholder}
        </span>
      </button>

      {open && (
        <div
          id={panelId}
          role="dialog"
          aria-label="Choose a date"
          onKeyDown={(event) => {
            if (event.key === "Escape") {
              event.stopPropagation();
              setOpen(false);
            }
          }}
          className="mt-2 rounded-2xl border border-line bg-paper p-3 shadow-soft"
        >
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setViewMonth((month) => moveMonth(month, -1))}
              aria-label="Previous month"
              className="flex h-10 w-10 items-center justify-center rounded-xl border border-line bg-paper text-muted transition-colors hover:border-seaglass hover:bg-wash hover:text-deep focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal"
            >
              <ChevronLeft className="h-4 w-4" aria-hidden="true" />
            </button>
            <p
              aria-live="polite"
              className="text-[12px] font-semibold text-deep"
            >
              {new Intl.DateTimeFormat("en-GB", {
                month: "long",
                year: "numeric",
              }).format(viewMonth)}
            </p>
            <button
              type="button"
              onClick={() => setViewMonth((month) => moveMonth(month, 1))}
              aria-label="Next month"
              className="flex h-10 w-10 items-center justify-center rounded-xl border border-line bg-paper text-muted transition-colors hover:border-seaglass hover:bg-wash hover:text-deep focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal"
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
              const selected = key === value;
              const isToday = key === today;
              const inMonth = day.getMonth() === viewMonth.getMonth();
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => choose(key)}
                  aria-pressed={selected}
                  aria-label={formatDate(key, {
                    weekday: "long",
                    day: "numeric",
                    month: "long",
                    year: "numeric",
                  })}
                  className={cn(
                    "flex h-10 items-center justify-center rounded-xl text-[12px] font-semibold tabular-nums transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal",
                    selected
                      ? "bg-teal text-white hover:bg-teal"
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
              onClick={() => choose(today)}
              className="min-h-9 rounded-lg px-2.5 text-[11px] font-semibold text-teal transition-colors hover:bg-wash hover:text-deep focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal"
            >
              Today
            </button>
            {value && (
              <button
                type="button"
                onClick={() => choose("")}
                className="min-h-9 rounded-lg px-2.5 text-[11px] font-semibold text-clay transition-colors hover:bg-wash focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal"
              >
                No date
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
