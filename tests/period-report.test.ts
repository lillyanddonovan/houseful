import { describe, it } from "node:test";
import assert from "node:assert/strict";
import type { CompletionRecord, HouseholdMember } from "@/lib/types";
import {
  buildMonthlyReport,
  resolveMonthRange,
  weeksForMonth,
  weeksRangeForMonth,
} from "@/lib/period-report";

const adult = (id: string): HouseholdMember => ({
  id,
  household_id: "house",
  user_id: `user-${id}`,
  display_name: id[0].toUpperCase() + id.slice(1),
  role: "adult",
  color: "#628B8D",
  emoji: "🙂",
  created_at: "2026-01-01T00:00:00.000Z",
});

const child = (id: string): HouseholdMember => ({
  ...adult(id),
  role: "child",
});

const completed = (
  id: string,
  points: number,
  completedBy: string | null,
  date: Date,
): CompletionRecord => ({
  id,
  title: `Task ${id}`,
  points,
  completed_at: date.toISOString(),
  completed_by: completedBy,
  room_id: null,
});

describe("monthly period ranges", () => {
  it("resolves months, previous/next keys and rejects future months", () => {
    const now = new Date(2026, 4, 15, 12);
    const may = resolveMonthRange("2026-05", now);
    assert.equal(may.key, "2026-05");
    assert.equal(may.label, "May 2026");
    assert.equal(may.previousKey, "2026-04");
    assert.equal(may.nextKey, "2026-06");
    assert.equal(may.isCurrentMonth, true);

    const january = resolveMonthRange("2026-01", now);
    assert.equal(january.previousKey, "2025-12");

    const december = resolveMonthRange("2025-12", now);
    assert.equal(december.nextKey, "2026-01");

    // Future and malformed months fall back to the current month.
    assert.equal(resolveMonthRange("2026-06", now).key, "2026-05");
    assert.equal(resolveMonthRange("2024-13", now).key, "2026-05");
    assert.equal(resolveMonthRange("not-a-month", now).key, "2026-05");
  });

  it("builds Sunday-to-Saturday week buckets overlapping a month", () => {
    const weeks = weeksForMonth(2026, 4); // May 2026 starts Friday
    assert.equal(weeks[0].startKey, "2026-04-26"); // Sunday
    assert.equal(weeks[0].endKey, "2026-05-02"); // Saturday
    assert.equal(weeks[0].label, "26 Apr – 2 May");
    assert.equal(weeks[weeks.length - 1].startKey, "2026-05-31");
    assert.equal(weeks[weeks.length - 1].endKey, "2026-06-06");
    // Range covers the complete weeks needed for weekly drill-down.
    const range = weeksRangeForMonth(2026, 4);
    assert.equal(range.start.getTime(), weeks[0].start.getTime());
    assert.equal(range.end.getTime(), new Date(2026, 5, 7).getTime());
  });
});

describe("monthly agreed-vs-actual report", () => {
  const alex = adult("alex");
  const sam = adult("sam");
  const kid = child("kid");
  const agreed = new Map([
    [alex.id, 60],
    [sam.id, 40],
  ]);

  const month = resolveMonthRange("2026-05", new Date(2026, 5, 10, 12));
  const completions = [
    completed("may-alex", 30, alex.id, new Date(2026, 4, 2, 10)),
    completed("may-sam", 10, sam.id, new Date(2026, 4, 2, 11)),
    completed("may-kid", 20, kid.id, new Date(2026, 4, 3, 10)),
    completed("week-next-sam", 50, sam.id, new Date(2026, 5, 2, 10)),
    completed("april-alex", 100, alex.id, new Date(2026, 3, 28, 10)),
  ];

  it("compares adult shares in the calendar month with the agreed split", () => {
    const report = buildMonthlyReport({
      month,
      completions,
      adults: [alex, sam],
      agreedSplit: agreed,
      now: new Date(2026, 5, 10, 12),
    });

    assert.equal(report.tasks, 3);
    assert.equal(report.totalPoints, 60);
    assert.equal(report.totalAdultPoints, 40);
    const alexRow = report.members.find((row) => row.memberId === alex.id);
    const samRow = report.members.find((row) => row.memberId === sam.id);
    assert.equal(alexRow?.points, 30);
    assert.equal(alexRow?.actualPct, 75);
    assert.equal(alexRow?.agreedPct, 60);
    assert.equal(samRow?.points, 10);
    assert.equal(samRow?.actualPct, 25);
    assert.equal(samRow?.agreedPct, 40);
  });

  it("provides full Sunday-to-Saturday weekly drill-down with historic data", () => {
    const report = buildMonthlyReport({
      month,
      completions,
      adults: [alex, sam],
      agreedSplit: agreed,
      selectedWeekKey: "2026-05-31",
      now: new Date(2026, 5, 10, 12),
    });

    const firstWeek = report.weeks.find((week) => week.week.key === "2026-04-26");
    assert.ok(firstWeek);
    // The week crossing into April includes the 28 April completion too;
    // month totals above remain limited to May dates.
    assert.equal(firstWeek.tasks, 3);
    assert.equal(firstWeek.totalAdultPoints, 140);
    assert.equal(
      firstWeek.members.find((row) => row.memberId === alex.id)?.actualPct,
      93,
    );

    // A week crossing into June shows its full week in drill-down.
    assert.ok(report.selectedWeek);
    assert.equal(report.selectedWeek.week.key, "2026-05-31");
    assert.deepEqual(
      report.selectedWeek.completions.map((record) => record.id),
      ["week-next-sam"],
    );
    assert.equal(report.selectedWeek.totalAdultPoints, 50);
    assert.equal(
      report.selectedWeek.members.find((row) => row.memberId === sam.id)
        ?.actualPct,
      100,
    );
  });

  it("ignores unknown weeks and reports null actual shares without adult points", () => {
    const empty = buildMonthlyReport({
      month,
      completions: [],
      adults: [alex, sam],
      agreedSplit: agreed,
      selectedWeekKey: "2026-05-03",
      now: new Date(2026, 4, 1, 8), // no week has started yet except first
    });
    assert.deepEqual(
      empty.weeks.map((week) => week.week.key),
      ["2026-04-26"],
    );
    assert.equal(empty.selectedWeek, null);
    assert.equal(empty.members[0].actualPct, null);

    const noAgreement = buildMonthlyReport({
      month,
      completions: [],
      adults: [alex],
      agreedSplit: null,
      selectedWeekKey: "2099-01-01",
      now: new Date(2026, 5, 10, 12),
    });
    assert.equal(noAgreement.members[0].agreedPct, null);
    assert.equal(noAgreement.selectedWeek, null);
  });
});
