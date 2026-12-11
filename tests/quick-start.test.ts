import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  QUICK_START_JOBS,
  QUICK_START_TOTALS,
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

  it("gives every starter job the rhythm needed to recur", () => {
    for (const job of QUICK_START_JOBS) {
      assert.ok(job.frequencyInterval > 0);
      assert.ok(job.frequencyUnit);
    }
  });
});
