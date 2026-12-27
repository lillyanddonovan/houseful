import { describe, it } from "node:test";
import assert from "node:assert/strict";
import type { CompletionRecord, HouseholdMember, Task } from "@/lib/types";
import {
  buildMonthlyReport,
  completionWeekKey,
  resolveMonthRange,
  weeksForMonth,
} from "@/lib/period-report";
import {
  dateKeyInTimeZone,
  formatDateTimeInTimeZone,
  startOfDateKey,
  startOfWeekInTimeZone,
  weekStartKeyInTimeZone,
} from "@/lib/time-zone";
import { completionSeries } from "@/lib/utils";

// 8:46pm Saturday 26 Dec 2026 in New York is 1:46am Sunday 27 Dec UTC.
const EASTERN_EVENING = new Date("2026-12-27T01:46:00.000Z");
const NY = "America/New_York";

const adult = (id: string): HouseholdMember => ({
  id,
  household_id: "house",
  user_id: `user-${id}`,
  display_name: id,
  role: "adult",
  color: "#628B8D",
  emoji: "🙂",
  created_at: "2026-01-01T00:00:00.000Z",
});

function doneTask(overrides: Partial<Task> = {}): Task {
  return {
    id: "task-1",
    household_id: "house",
    room_id: null,
    room: null,
    title: "Wipe the benches",
    notes: null,
    category: "cleaning",
    status: "done",
    priority: "medium",
    points: 10,
    duration_minutes: 10,
    frequency_interval: 1,
    frequency_unit: "week",
    frequency_weekday: null,
    frequency_monthday: null,
    due_date: null,
    last_completed_at: EASTERN_EVENING.toISOString(),
    completed_at: EASTERN_EVENING.toISOString(),
    completed_by: "alex",
    created_by: "u1",
    created_at: "2026-12-01T12:00:00.000Z",
    updated_at: EASTERN_EVENING.toISOString(),
    assignees: [],
    ...overrides,
  };
}

function completion(overrides: Partial<CompletionRecord> = {}): CompletionRecord {
  return {
    id: "done-1",
    title: "Wipe the benches",
    points: 10,
    completed_at: EASTERN_EVENING.toISOString(),
    completed_by: "alex",
    room_id: null,
    ...overrides,
  };
}

describe("viewer timezone dates", () => {
  it("keeps an Eastern evening completion on Saturday 26 Dec", () => {
    assert.equal(dateKeyInTimeZone(EASTERN_EVENING, NY), "2026-12-26");
    assert.equal(dateKeyInTimeZone(EASTERN_EVENING, "UTC"), "2026-12-27");
    assert.match(formatDateTimeInTimeZone(EASTERN_EVENING.toISOString(), NY), /26 Dec/);
    assert.doesNotMatch(
      formatDateTimeInTimeZone(EASTERN_EVENING.toISOString(), NY),
      /27 Dec/,
    );
  });

  it("uses the local Sunday-Saturday week instead of the UTC week", () => {
    assert.equal(weekStartKeyInTimeZone(EASTERN_EVENING, NY), "2026-12-20");
    assert.equal(weekStartKeyInTimeZone(EASTERN_EVENING, "UTC"), "2026-12-27");
    assert.equal(
      startOfWeekInTimeZone(EASTERN_EVENING, NY).toISOString(),
      "2026-12-20T05:00:00.000Z",
    );
  });

  it("buckets the last seven day chart by the viewer's local days", () => {
    const series = completionSeries(
      [doneTask()],
      7,
      new Date("2026-12-27T04:00:00.000Z"), // Sat 26 Dec 11pm New York
      NY,
    );
    const last = series[series.length - 1];
    assert.equal(last.key, "2026-12-26");
    assert.equal(last.points, 10);
  });

  it("resolves month boundaries in the viewer's timezone", () => {
    const december = resolveMonthRange(
      "2026-12",
      new Date("2026-12-27T04:00:00.000Z"),
      NY,
    );
    assert.equal(december.start.toISOString(), "2026-12-01T05:00:00.000Z");
    assert.equal(december.end.toISOString(), "2027-01-01T05:00:00.000Z");
    assert.equal(december.isCurrentMonth, true);
  });

  it("keeps the Dec 26 evening completion in the Dec 20 week, not Dec 27", () => {
    const record = completion();
    assert.equal(completionWeekKey(record, NY), "2026-12-20");
    assert.equal(completionWeekKey(record, "UTC"), "2026-12-27");

    const weeks = weeksForMonth(2026, 11, NY);
    const weekLabels = weeks.map((week) => week.startKey);
    assert.ok(weekLabels.includes("2026-12-20"));

    const month = resolveMonthRange(
      "2026-12",
      new Date("2026-12-27T04:00:00.000Z"),
      NY,
    );
    const report = buildMonthlyReport({
      month,
      completions: [record],
      adults: [adult("alex")],
      agreedSplit: null,
      selectedWeekKey: "2026-12-20",
      now: new Date("2026-12-27T04:00:00.000Z"),
      timeZone: NY,
    });
    assert.equal(report.tasks, 1);
    assert.equal(report.totalPoints, 10);
    assert.deepEqual(
      report.selectedWeek?.completions.map((item) => item.id),
      ["done-1"],
    );
    assert.equal(
      report.weeks.some((week) => week.week.key === "2026-12-27"),
      false,
    );
  });

  it("builds timezone-aware day boundaries", () => {
    assert.equal(
      startOfDateKey("2026-12-26", NY).toISOString(),
      "2026-12-26T05:00:00.000Z",
    );
  });
});
