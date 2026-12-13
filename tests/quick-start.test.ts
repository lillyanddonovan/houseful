import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  QUICK_START_JOBS,
  QUICK_START_TOTALS,
  QUICK_START_WEEK,
  groupQuickStartJobs,
} from "@/lib/quick-start";

describe("quick start", () => {
  it("starts a household with exactly three jobs", () => {
    assert.equal(QUICK_START_JOBS.length, 3);
    assert.equal(groupQuickStartJobs().length, 3);
  });

  it("keeps the first run inside a short time budget", () => {
    assert.equal(QUICK_START_TOTALS.points, 35);
    assert.equal(QUICK_START_TOTALS.minutes, 35);
    assert.ok(QUICK_START_TOTALS.minutes <= 45);
  });

  it("spreads one job across each common area", () => {
    const rooms = groupQuickStartJobs();

    assert.deepEqual(
      rooms.map((room) => room.name),
      ["Kitchen", "Bathroom", "Living room"],
    );

    for (const room of rooms) {
      assert.equal(room.jobs.length, 1);
      assert.ok(room.jobs[0].points > 0);
      assert.ok(room.jobs[0].durationMinutes > 0);
    }
  });

  it("gives every first-run job the rhythm needed to recur", () => {
    for (const job of QUICK_START_JOBS) {
      assert.ok(job.frequencyInterval > 0);
      assert.ok(job.frequencyUnit);
    }
  });

  it("seeds a gentle first week instead of stopping after day one", () => {
    const byDay = new Map<number, number>();
    for (const job of QUICK_START_WEEK) {
      const day = job.dayOffset ?? 0;
      byDay.set(day, (byDay.get(day) ?? 0) + 1);
    }

    assert.equal(QUICK_START_WEEK.length, 15);
    assert.equal(byDay.get(0), 3);
    for (let day = 1; day < 7; day += 1) {
      assert.equal(byDay.get(day), 2);
    }
    assert.ok(
      QUICK_START_WEEK.every((job) => (job.dayOffset ?? 0) < 7),
    );
  });
});
