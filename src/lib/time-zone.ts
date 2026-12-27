export const TIME_ZONE_COOKIE_KEY = "houseful_time_zone";

export type ZonedDateParts = {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
};

function pad(value: number) {
  return String(value).padStart(2, "0");
}

function localParts(date: Date): ZonedDateParts {
  return {
    year: date.getFullYear(),
    month: date.getMonth() + 1,
    day: date.getDate(),
    hour: date.getHours(),
    minute: date.getMinutes(),
    second: date.getSeconds(),
  };
}

/**
 * Split an instant into calendar parts in the viewer's timezone. Falls back to
 * the runtime's local timezone when the zone is missing or unrecognized.
 */
export function zonedParts(
  date: Date,
  timeZone?: string | null,
): ZonedDateParts {
  if (!timeZone) return localParts(date);
  try {
    const parts = new Intl.DateTimeFormat("en-GB", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hourCycle: "h23",
    }).formatToParts(date);
    const part = (type: Intl.DateTimeFormatPartTypes) =>
      parts.find((entry) => entry.type === type)?.value ?? "";
    const year = Number(part("year"));
    const month = Number(part("month"));
    const day = Number(part("day"));
    if (!year || !month || !day) return localParts(date);
    return {
      year,
      month,
      day,
      hour: Number(part("hour")) % 24,
      minute: Number(part("minute")),
      second: Number(part("second")),
    };
  } catch {
    return localParts(date);
  }
}

export function isValidTimeZone(value: string) {
  try {
    new Intl.DateTimeFormat("en-GB", { timeZone: value }).format(new Date());
    return true;
  } catch {
    return false;
  }
}

export function dateKeyInTimeZone(date: Date, timeZone?: string | null) {
  const parts = zonedParts(date, timeZone);
  return `${parts.year}-${pad(parts.month)}-${pad(parts.day)}`;
}

export function todayKeyInTimeZone(
  reference = new Date(),
  timeZone?: string | null,
) {
  return dateKeyInTimeZone(reference, timeZone);
}

export function addDateKeyDays(dateKey: string, days: number) {
  const [year, month, day] = dateKey.split("-").map(Number);
  const civil = new Date(Date.UTC(year, (month || 1) - 1, day || 1));
  civil.setUTCDate(civil.getUTCDate() + days);
  return civil.toISOString().slice(0, 10);
}

function offsetMsAt(utcMs: number, timeZone: string) {
  const rounded = Math.floor(utcMs / 1000) * 1000;
  const parts = zonedParts(new Date(rounded), timeZone);
  const asUtc = Date.UTC(
    parts.year,
    parts.month - 1,
    parts.day,
    parts.hour,
    parts.minute,
    parts.second,
  );
  return asUtc - rounded;
}

/**
 * Convert a wall-clock date/time in a timezone to the matching instant. With
 * no timezone, behaves like the normal local Date constructor.
 */
export function zonedDateTime(
  year: number,
  monthIndex: number,
  day: number,
  hour = 0,
  minute = 0,
  second = 0,
  timeZone?: string | null,
) {
  if (!timeZone) {
    return new Date(year, monthIndex, day, hour, minute, second);
  }
  const wallTime = Date.UTC(year, monthIndex, day, hour, minute, second);
  let instant = wallTime - offsetMsAt(wallTime, timeZone);
  const settled = wallTime - offsetMsAt(instant, timeZone);
  if (settled !== instant) instant = settled;
  return new Date(instant);
}

export function startOfDateKey(dateKey: string, timeZone?: string | null) {
  const [year, month, day] = dateKey.split("-").map(Number);
  return zonedDateTime(year, (month || 1) - 1, day || 1, 0, 0, 0, timeZone);
}

export function weekStartKeyInTimeZone(
  date: Date,
  timeZone?: string | null,
) {
  const key = dateKeyInTimeZone(date, timeZone);
  const [year, month, day] = key.split("-").map(Number);
  const civil = new Date(Date.UTC(year, (month || 1) - 1, day || 1));
  civil.setUTCDate(civil.getUTCDate() - civil.getUTCDay());
  return civil.toISOString().slice(0, 10);
}

export function startOfWeekInTimeZone(
  date = new Date(),
  timeZone?: string | null,
) {
  return startOfDateKey(weekStartKeyInTimeZone(date, timeZone), timeZone);
}

export function startOfTodayInTimeZone(
  date = new Date(),
  timeZone?: string | null,
) {
  return startOfDateKey(dateKeyInTimeZone(date, timeZone), timeZone);
}

/**
 * Format a stored timestamp in the viewer's timezone so server-rendered pages
 * match their local calendar day instead of the server's UTC day.
 */
export function formatDateTimeInTimeZone(
  value: string,
  timeZone?: string | null,
) {
  const date = new Date(value);
  const options: Intl.DateTimeFormatOptions = {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  };
  if (timeZone) {
    try {
      return new Intl.DateTimeFormat("en-GB", {
        ...options,
        timeZone,
      }).format(date);
    } catch {
      // Fall back to the runtime timezone below.
    }
  }
  return new Intl.DateTimeFormat("en-GB", options).format(date);
}
