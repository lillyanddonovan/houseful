import type {
  CompletionRecord,
  HouseholdMember,
} from "@/lib/types";
import {
  addDateKeyDays,
  dateKeyInTimeZone,
  startOfDateKey,
  weekStartKeyInTimeZone,
  zonedDateTime,
} from "@/lib/time-zone";
import { formatDate } from "@/lib/utils";

export type MonthRange = {
  key: string;
  year: number;
  monthIndex: number;
  start: Date;
  /** Exclusive end: first moment of the next month. */
  end: Date;
  label: string;
  previousKey: string;
  nextKey: string;
  isCurrentMonth: boolean;
};

export type WeekBucket = {
  key: string;
  start: Date;
  /** Saturday (last day) of the Sunday-to-Saturday week. */
  end: Date;
  startKey: string;
  endKey: string;
  label: string;
};

export type PeriodMemberSummary = {
  memberId: string;
  points: number;
  tasks: number;
  actualPct: number | null;
  agreedPct: number | null;
};

export type PeriodSummary = {
  totalPoints: number;
  totalAdultPoints: number;
  tasks: number;
  members: PeriodMemberSummary[];
};

export type WeeklyReport = PeriodSummary & {
  week: WeekBucket;
  completions: CompletionRecord[];
};

export type MonthlyReport = PeriodSummary & {
  month: MonthRange;
  weeks: WeeklyReport[];
  selectedWeek: WeeklyReport | null;
  selectedWeekKey: string | null;
};

function monthKey(year: number, monthIndex: number) {
  return `${year}-${String(monthIndex + 1).padStart(2, "0")}`;
}

export function monthKeyForDate(date = new Date(), timeZone?: string | null) {
  if (timeZone) return dateKeyInTimeZone(date, timeZone).slice(0, 7);
  return monthKey(date.getFullYear(), date.getMonth());
}

export function resolveMonthRange(
  value: string | null | undefined,
  now = new Date(),
  timeZone?: string | null,
): MonthRange {
  const currentKey = monthKeyForDate(now, timeZone);
  let year = now.getFullYear();
  let monthIndex = now.getMonth();
  if (timeZone) {
    const parts = dateKeyInTimeZone(now, timeZone).split("-").map(Number);
    year = parts[0];
    monthIndex = (parts[1] || 1) - 1;
  }
  const match =
    typeof value === "string"
      ? /^(\d{4})-(0[1-9]|1[0-2])$/.exec(value)
      : null;
  if (match) {
    const parsedYear = Number(match[1]);
    const parsedMonth = Number(match[2]) - 1;
    const isFuture = `${parsedYear}-${String(parsedMonth + 1).padStart(2, "0")}` > currentKey;
    if (parsedYear >= 2000 && parsedYear <= 2100 && !isFuture) {
      year = parsedYear;
      monthIndex = parsedMonth;
    }
  }
  const start = zonedDateTime(year, monthIndex, 1, 0, 0, 0, timeZone);
  const end = zonedDateTime(year, monthIndex + 1, 1, 0, 0, 0, timeZone);
  const previousIndex = monthIndex === 0 ? 11 : monthIndex - 1;
  const previousYear = monthIndex === 0 ? year - 1 : year;
  const nextIndex = monthIndex === 11 ? 0 : monthIndex + 1;
  const nextYear = monthIndex === 11 ? year + 1 : year;
  const labelOptions: Intl.DateTimeFormatOptions = {
    month: "long",
    year: "numeric",
  };
  if (timeZone) labelOptions.timeZone = timeZone;
  return {
    key: monthKey(year, monthIndex),
    year,
    monthIndex,
    start,
    end,
    label: new Intl.DateTimeFormat("en-GB", labelOptions).format(start),
    previousKey: monthKey(previousYear, previousIndex),
    nextKey: monthKey(nextYear, nextIndex),
    isCurrentMonth: currentKey === monthKey(year, monthIndex),
  };
}

/** All Sunday-to-Saturday weeks that overlap the calendar month. */
export function weeksForMonth(
  year: number,
  monthIndex: number,
  timeZone?: string | null,
): WeekBucket[] {
  const monthStartKey = `${year}-${String(monthIndex + 1).padStart(2, "0")}-01`;
  const monthEndCivil = new Date(Date.UTC(year, monthIndex + 1, 0));
  const monthEndKey = monthEndCivil.toISOString().slice(0, 10);
  const firstWeekStart = weekStartKeyInTimeZone(
    startOfDateKey(monthStartKey, timeZone),
    timeZone,
  );
  const weeks: WeekBucket[] = [];
  let cursorKey = firstWeekStart;
  while (cursorKey <= monthEndKey) {
    const endKey = addDateKeyDays(cursorKey, 6);
    const start = startOfDateKey(cursorKey, timeZone);
    const end = startOfDateKey(endKey, timeZone);
    const label = `${formatDate(cursorKey, {
      month: "short",
      day: "numeric",
    })} – ${formatDate(endKey, { month: "short", day: "numeric" })}`;
    weeks.push({
      key: cursorKey,
      start,
      end,
      startKey: cursorKey,
      endKey,
      label,
    });
    cursorKey = addDateKeyDays(cursorKey, 7);
  }
  return weeks;
}

/** The inclusive bounds needed to load every completion in a month's weeks. */
export function weeksRangeForMonth(
  year: number,
  monthIndex: number,
  timeZone?: string | null,
) {
  const weeks = weeksForMonth(year, monthIndex, timeZone);
  const first = weeks[0];
  const last = weeks[weeks.length - 1];
  return {
    start: first.start,
    end: startOfDateKey(addDateKeyDays(last.startKey, 7), timeZone),
  };
}

export function completionWeekKey(
  record: CompletionRecord,
  timeZone?: string | null,
) {
  if (!record.completed_at) return null;
  return weekStartKeyInTimeZone(new Date(record.completed_at), timeZone);
}

export function completionInRange(
  record: CompletionRecord,
  start: Date,
  end: Date,
) {
  if (!record.completed_at) return false;
  const at = new Date(record.completed_at).getTime();
  return at >= start.getTime() && at < end.getTime();
}

export function summarizeCompletions(
  completions: CompletionRecord[],
  adults: HouseholdMember[],
  agreedSplit: Map<string, number> | null,
): PeriodSummary {
  const adultIds = new Set(adults.map((adult) => adult.id));
  const adultCompletions = completions.filter(
    (record) =>
      record.completed_by !== null && adultIds.has(record.completed_by),
  );
  const totalAdultPoints = adultCompletions.reduce(
    (sum, record) => sum + record.points,
    0,
  );

  const members = adults.map((adult) => {
    const own = adultCompletions.filter(
      (record) => record.completed_by === adult.id,
    );
    const points = own.reduce((sum, record) => sum + record.points, 0);
    return {
      memberId: adult.id,
      points,
      tasks: own.length,
      actualPct:
        totalAdultPoints > 0
          ? Math.round((points / totalAdultPoints) * 100)
          : null,
      agreedPct: agreedSplit ? (agreedSplit.get(adult.id) ?? 0) : null,
    };
  });

  return {
    totalPoints: completions.reduce((sum, record) => sum + record.points, 0),
    totalAdultPoints,
    tasks: completions.length,
    members,
  };
}

/**
 * Builds the monthly agreed-vs-actual report and its Sunday-to-Saturday week
 * buckets. Month totals only count dates inside the calendar month; each week
 * bucket counts its complete Sunday-to-Saturday range so the drill-down can
 * show the whole week even when it crosses a month boundary.
 */
export function buildMonthlyReport({
  month,
  completions,
  adults,
  agreedSplit,
  selectedWeekKey,
  now = new Date(),
  timeZone,
}: {
  month: MonthRange;
  completions: CompletionRecord[];
  adults: HouseholdMember[];
  agreedSplit: Map<string, number> | null;
  selectedWeekKey?: string | null;
  now?: Date;
  timeZone?: string | null;
}): MonthlyReport {
  const monthCompletions = completions.filter((record) =>
    completionInRange(record, month.start, month.end),
  );
  const monthSummary = summarizeCompletions(
    monthCompletions,
    adults,
    agreedSplit,
  );

  const weeks = weeksForMonth(month.year, month.monthIndex, timeZone)
    // Current months should not show empty weeks that have not started yet.
    .filter((week) => week.start.getTime() <= now.getTime())
    .map((week) => {
      const weekCompletions = completions
        .filter(
          (record) => completionWeekKey(record, timeZone) === week.key,
        )
        .sort((a, b) =>
          (b.completed_at ?? "").localeCompare(a.completed_at ?? ""),
        );
      return {
        week,
        completions: weekCompletions,
        ...summarizeCompletions(weekCompletions, adults, agreedSplit),
      };
    });

  const selectedWeek =
    weeks.find((week) => week.week.key === selectedWeekKey) ?? null;

  return {
    month,
    ...monthSummary,
    weeks,
    selectedWeek,
    selectedWeekKey: selectedWeek?.week.key ?? null,
  };
}
