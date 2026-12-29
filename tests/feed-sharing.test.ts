import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  cleanNotes,
  composeTaskNotes,
  shareToFeed,
} from "@/lib/utils";

describe("task feed sharing", () => {
  it("shares by default and keeps the marker out of the notes", () => {
    const notes = composeTaskNotes("Wipe the benches", {
      shareToFeed: true,
    });

    assert.equal(notes, "Wipe the benches");
    assert.equal(shareToFeed(notes), true);
    assert.equal(cleanNotes(notes), "Wipe the benches");
  });

  it("round-trips an opt-out without leaking the marker", () => {
    const notes = composeTaskNotes("Private paperwork", {
      shareToFeed: false,
    });

    assert.match(notes ?? "", /\[\[feed:off\]\]/);
    assert.equal(shareToFeed(notes), false);
    assert.equal(cleanNotes(notes), "Private paperwork");
  });

  it("keeps the other task markers intact", () => {
    const notes = composeTaskNotes("Clean the gutters", {
      seasonMonths: [4, 10],
      snoozedUntil: "2026-12-20",
      shareToFeed: false,
    });

    assert.match(notes ?? "", /\[\[season:4,10\]\]/);
    assert.match(notes ?? "", /\[\[snooze:2026-12-20\]\]/);
    assert.equal(shareToFeed(notes), false);
    assert.equal(cleanNotes(notes), "Clean the gutters");
  });

  it("treats an empty note as shared", () => {
    assert.equal(shareToFeed(null), true);
    assert.equal(shareToFeed(""), true);
  });
});

import {
  buildMemberFeedSummary,
  feedAutopostDue,
  memberFeedMode,
  memberFeedShareLabel,
  memberSummaryIntervalMs,
  memberSummaryIsDue,
  memberSummarySlotKey,
} from "@/lib/feed";
import { DEMO_HOUSEHOLD, DEMO_MEMBERS } from "@/lib/demo";
import type { Task } from "@/lib/types";

const member = DEMO_MEMBERS[0];
const summaryMember = {
  ...member,
  feed_share_mode: "summary" as const,
  feed_summary_count: 2,
  feed_summary_period: "day" as const,
  feed_last_summary_at: null,
};

function doneTask(overrides: Partial<Task> = {}): Task {
  return {
    id: "task-1",
    household_id: member.household_id,
    room_id: null,
    room: null,
    title: "Wipe the benches",
    notes: null,
    category: "cleaning",
    status: "done",
    priority: "medium",
    points: 10,
    duration_minutes: 15,
    frequency_interval: null,
    frequency_unit: null,
    due_date: null,
    last_completed_at: null,
    created_by: "user-1",
    completed_by: member.id,
    completed_at: new Date().toISOString(),
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
    assignees: [member],
    ...overrides,
  };
}

describe("per-member feed sharing", () => {
  it("resolves each member's sharing mode and summary interval", () => {
    assert.equal(memberFeedMode(summaryMember, DEMO_HOUSEHOLD), "summary");
    assert.equal(memberFeedMode(member, DEMO_HOUSEHOLD), "items");
    assert.equal(
      memberSummaryIntervalMs(summaryMember),
      12 * 60 * 60 * 1000,
    );
    assert.equal(memberSummaryIsDue(summaryMember, DEMO_HOUSEHOLD), true);
    assert.match(
      memberFeedShareLabel(summaryMember, DEMO_HOUSEHOLD),
      /2 times a day/,
    );
  });

  it("builds a personal summary with only that member's finished tasks", () => {
    const summary = buildMemberFeedSummary({
      household: DEMO_HOUSEHOLD,
      member,
      tasks: [
        doneTask(),
        doneTask({
          id: "task-2",
          title: "Someone else's task",
          completed_by: DEMO_MEMBERS[1].id,
        }),
      ],
      since: new Date(Date.now() - 60_000).toISOString(),
    });
    assert.ok(summary);
    assert.match(summary.body, /Wipe the benches/);
    assert.doesNotMatch(summary.body, /Someone else/);
    assert.equal(summary.title.includes(member.display_name), true);
  });

  it("schedules summaries by calendar day and week", () => {
    const daily = {
      ...summaryMember,
      feed_summary_count: 1,
      feed_summary_period: "day" as const,
    };
    const morning = new Date("2026-12-21T09:00:00Z");
    const evening = new Date("2026-12-21T21:00:00Z");
    const nextDay = new Date("2026-12-22T09:00:00Z");
    assert.equal(
      memberSummarySlotKey(daily, morning, "UTC"),
      memberSummarySlotKey(daily, evening, "UTC"),
    );
    assert.equal(
      memberSummaryIsDue(
        { ...daily, feed_last_summary_at: morning.toISOString() },
        DEMO_HOUSEHOLD,
        evening,
        "UTC",
      ),
      false,
    );
    assert.equal(
      memberSummaryIsDue(
        { ...daily, feed_last_summary_at: evening.toISOString() },
        DEMO_HOUSEHOLD,
        nextDay,
        "UTC",
      ),
      true,
    );
    const twiceDaily = { ...daily, feed_summary_count: 2 };
    assert.notEqual(
      memberSummarySlotKey(twiceDaily, morning, "UTC"),
      memberSummarySlotKey(twiceDaily, evening, "UTC"),
    );
    assert.equal(
      memberSummaryIsDue(
        { ...twiceDaily, feed_last_summary_at: morning.toISOString() },
        DEMO_HOUSEHOLD,
        evening,
        "UTC",
      ),
      true,
    );

    const weekly = {
      ...summaryMember,
      feed_summary_count: 1,
      feed_summary_period: "week" as const,
    };
    const monday = new Date("2026-12-21T09:00:00Z");
    const saturday = new Date("2026-12-26T18:00:00Z");
    const nextSunday = new Date("2026-12-27T09:00:00Z");
    assert.equal(
      memberSummarySlotKey(weekly, monday, "UTC"),
      memberSummarySlotKey(weekly, saturday, "UTC"),
    );
    assert.notEqual(
      memberSummarySlotKey(weekly, saturday, "UTC"),
      memberSummarySlotKey(weekly, nextSunday, "UTC"),
    );
  });

  it("skips a summary when nothing was finished in the period", () => {
    const summary = buildMemberFeedSummary({
      household: DEMO_HOUSEHOLD,
      member,
      tasks: [doneTask({ completed_at: new Date(0).toISOString() })],
      since: new Date(Date.now() - 60_000).toISOString(),
    });
    assert.equal(summary, null);
  });
});

describe("Houseful daily summary schedule", () => {
  const dailyHousehold = {
    ...DEMO_HOUSEHOLD,
    feed_autopost: "daily" as const,
    feed_autopost_hour: 18,
    feed_last_autopost_at: null,
  };

  it("catches up immediately after the toggle is enabled", () => {
    const morning = new Date("2026-12-29T09:00:00Z");
    assert.equal(feedAutopostDue(dailyHousehold, morning, "UTC"), true);
  });

  it("does not post twice on the same local day", () => {
    const evening = new Date("2026-12-29T18:30:00Z");
    const household = {
      ...dailyHousehold,
      feed_last_autopost_at: "2026-12-29T18:00:00Z",
    };
    assert.equal(feedAutopostDue(household, evening, "UTC"), false);
  });

  it("waits for the daily hour on later days", () => {
    const household = {
      ...dailyHousehold,
      feed_last_autopost_at: "2026-12-28T18:00:00Z",
    };
    assert.equal(
      feedAutopostDue(household, new Date("2026-12-29T09:00:00Z"), "UTC"),
      false,
    );
    assert.equal(
      feedAutopostDue(household, new Date("2026-12-29T18:00:00Z"), "UTC"),
      true,
    );
  });

  it("stays off when the toggle is off", () => {
    assert.equal(
      feedAutopostDue(
        { ...dailyHousehold, feed_autopost: "off" },
        new Date("2026-12-29T18:00:00Z"),
        "UTC",
      ),
      false,
    );
  });
});
