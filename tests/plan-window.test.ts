import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  DEFAULT_PLAN_MINUTES,
  PLAN_WINDOW_OPTIONS,
  isPlanWindow,
  normalizePlanMinutes,
  planWindowLabel,
} from "@/lib/plan-window";

describe("daily plan window", () => {
  it("offers the supported budgets", () => {
    assert.deepEqual([...PLAN_WINDOW_OPTIONS], [15, 30, 45, 60]);
    assert.equal(DEFAULT_PLAN_MINUTES, 60);
  });

  it("accepts only the supported budgets", () => {
    for (const minutes of PLAN_WINDOW_OPTIONS) {
      assert.ok(isPlanWindow(minutes));
    }
    for (const value of [0, 10, 20, 120, "30", null, undefined]) {
      assert.equal(isPlanWindow(value), false);
    }
  });

  it("normalizes stored values, keeping null as a whole-day plan", () => {
    assert.equal(normalizePlanMinutes(30), 30);
    assert.equal(normalizePlanMinutes("45"), 45);
    assert.equal(normalizePlanMinutes(null), null);
    assert.equal(normalizePlanMinutes(undefined), null);
    assert.equal(normalizePlanMinutes(""), null);
    // Anything unsupported falls back to planning the whole day.
    assert.equal(normalizePlanMinutes(90), null);
    assert.equal(normalizePlanMinutes("soon"), null);
  });

  it("labels the budget for the household", () => {
    assert.equal(planWindowLabel(null), "the whole plan");
    assert.equal(planWindowLabel(15), "15 min a day");
    assert.equal(planWindowLabel(60), "60 min a day");
  });
});
