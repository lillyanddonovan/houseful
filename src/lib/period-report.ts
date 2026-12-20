import type {
  CompletionRecord,
  HouseholdMember,
} from "@/lib/types";
import { addDays, formatDate, startOfWeek, toDateKey } from "@/lib/utils";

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

export function monthKeyForDate(date = new Date()) {
  return monthKey(date.getFullYear(), date.getMonth());
}

export function resolveMonthRange(
  value: string | null | undefined,
  now = new Date(),
): MonthRange {
  const currentKey = monthKeyForDate(now);
  let year = now.getFullYear();
  let monthIndex = now.getMonth();
  const match =
    typeof value === "string"
      ? /^(\d{4})-(0[1-9]|1[0-2])$/.exec(value)
      : null;
  if (match) {
    const parsedYear = Number(match[1]);
    const parsedMonth = Number(match[2]) - 1;
    const isFuture =
      parsedYear > now.getFullYear() ||
      (parsedYear === now.getFullYear() && parsedMonth > now.getMonth());
    if (parsedYear >= 2000 && parsedYear <= 2100 && !isFuture) {
      year = parsedYear;
      monthIndex = parsedMonth;
    }
  }
  const start = new Date(year, monthIndex, 1);
  const end = new Date(year, monthIndex + 1, 1);
  const previousIndex = monthIndex === 0 ? 11 : monthIndex - 1;
  const previousYear = monthIndex === 0 ? year - 1 : year;
  const nextIndex = monthIndex === 11 ? 0 : monthIndex + 1;
  const nextYear = monthIndex === 11 ? year + 1 : year;
  return {
    key: monthKey(year, monthIndex),
    year,
    monthIndex,
    start,
    end,
    label: new Intl.DateTimeFormat("en-GB", {
      month: "long",
      year: "numeric",
    }).format(start),
    previousKey: monthKey(previousYear, previousIndex),
    nextKey: monthKey(nextYear, nextIndex),
    isCurrentMonth: currentKey === monthKey(year, monthIndex),
  };
}

/** All Sunday-to-Saturday weeks that overlap the calendar month. */
export function weeksForMonth(year: number, monthIndex: number): WeekBucket[] {
  const monthStart = new Date(year, monthIndex, 1);
  const monthEnd = new Date(year, monthIndex + 1, 0);
  const weeks: WeekBucket[] = [];
  let cursor = startOfWeek(monthStart);
  while (cursor.getTime() <= monthEnd.getTime()) {
    const end = addDays(cursor, 6);
    const startKey = toDateKey(cursor);
    const endKey = toDateKey(end);
    const label = `${formatDate(startKey, {
      month: "short",
      day: "numeric",
    })} – ${formatDate(endKey, { month: "short", day: "numeric" })}`;
    weeks.push({
      key: startKey,
      start: cursor,
      end,
      startKey,
      endKey,
      label,
    });
    cursor = addDays(cursor, 7);
  }
  return weeks;
}

/** The inclusive bounds needed to load every completion in a month's weeks. */
export function weeksRangeForMonth(year: number, monthIndex: number) {
  const weeks = weeksForMonth(year, monthIndex);
  const first = weeks[0];
  const last = weeks[weeks.length - 1];
  return {
    start: first.start,
    end: addDays(last.start, 7),
  };
}

export function completionWeekKey(record: CompletionRecord) {
  if (!record.completed_at) return null;
  return toDateKey(startOfWeek(new Date(record.completed_at)));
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
}: {
  month: MonthRange;
  completions: CompletionRecord[];
  adults: HouseholdMember[];
  agreedSplit: Map<string, number> | null;
  selectedWeekKey?: string | null;
  now?: Date;
}): MonthlyReport {
  const monthCompletions = completions.filter((record) =>
    completionInRange(record, month.start, month.end),
  );
  const monthSummary = summarizeCompletions(
    monthCompletions,
    adults,
    agreedSplit,
  );

  const weeks = weeksForMonth(month.year, month.monthIndex)
    // Current months should not show empty weeks that have not started yet.
    .filter((week) => week.start.getTime() <= now.getTime())
    .map((week) => {
      const weekCompletions = completions
        .filter((record) => completionWeekKey(record) === week.key)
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
