import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  FIRST_WEEK_DAYS,
  FIRST_WEEK_LIMIT,
  ROLLOUT_DAYS,
  rolloutDayLimit,
  rolloutDueDates,
} from "@/lib/rollout";
import { addDays, toDateKey } from "@/lib/utils";
import type { RolloutCandidate } from "@/lib/rollout";

const START = new Date(2026, 4, 11, 12, 0, 0, 0);
const dateAt = (day: number) => toDateKey(addDays(START, day));

function candidate(overrides: Partial<RolloutCandidate> = {}): RolloutCandidate {
  return {
    lastCompletedAt: null,
    frequencyInterval: 1,
    frequencyUnit: "week",
    points: 10,
    ...overrides,
  };
}

function datesByDay(dates: string[]) {
  const counts = new Map<string, number>();
  for (const date of dates) counts.set(date, (counts.get(date) ?? 0) + 1);
  return counts;
}

describe("setup rollout", () => {
  it("caps the first week at three jobs a day", () => {
    const dates = rolloutDueDates(
      Array.from({ length: 12 }, () => candidate()),
      START,
    );
    const counts = datesByDay(dates);

    for (let day = 0; day < 4; day += 1) {
      assert.equal(counts.get(dateAt(day)), FIRST_WEEK_LIMIT);
    }
    assert.equal(dates.length, 12);
  });

  it("fits a large selection inside the first month", () => {
    const dates = rolloutDueDates(
      Array.from({ length: 100 }, () => candidate()),
      START,
    );
    const counts = datesByDay(dates);
    const firstWeek = Array.from({ length: FIRST_WEEK_DAYS }, (_, day) =>
      counts.get(dateAt(day)) ?? 0,
    );

    assert.ok(firstWeek.every((count) => count <= FIRST_WEEK_LIMIT));
    assert.equal(
      firstWeek.reduce((sum, count) => sum + count, 0),
      FIRST_WEEK_DAYS * FIRST_WEEK_LIMIT,
    );

    const latest = Math.max(
      ...dates.map((date) => {
        const index = Array.from({ length: ROLLOUT_DAYS }, (_, day) =>
          dateAt(day),
        ).indexOf(date);
        return index;
      }),
    );
    assert.ok(latest < ROLLOUT_DAYS);
  });

  it("puts the jobs that have waited longest first", () => {
    const old = new Date(START);
    old.setDate(old.getDate() - 30);
    const recent = new Date(START);
    recent.setDate(recent.getDate() - 1);
    const middle = new Date(START);
    middle.setDate(middle.getDate() - 3);

    const dates = rolloutDueDates(
      [
        candidate({ lastCompletedAt: recent.toISOString() }),
        candidate({ lastCompletedAt: old.toISOString() }),
        candidate({ lastCompletedAt: middle.toISOString() }),
        candidate({ lastCompletedAt: middle.toISOString() }),
        candidate({ lastCompletedAt: middle.toISOString() }),
      ],
      START,
    );

    assert.equal(dates[1], dateAt(0));
    assert.equal(dates[0], dateAt(1));
  });

  it("keeps the daily cap at three once the selection is small", () => {
    assert.equal(rolloutDayLimit(0, 20), 3);
    assert.equal(rolloutDayLimit(7, 20), 3);
    assert.equal(rolloutDayLimit(7, 100), 4);
  });
});
