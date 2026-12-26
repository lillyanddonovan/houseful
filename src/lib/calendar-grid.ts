import { addDays, startOfWeek } from "@/lib/utils";

export function monthStart(date: Date) {
  return new Date(date.getFullYear(), date.getMonth(), 1, 12, 0, 0, 0);
}

export function moveMonth(date: Date, delta: number) {
  return new Date(date.getFullYear(), date.getMonth() + delta, 1, 12, 0, 0, 0);
}

export function monthDays(month: Date) {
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
