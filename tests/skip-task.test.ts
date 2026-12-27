import { describe, it } from "node:test";
import assert from "node:assert/strict";
import type { Task } from "@/lib/types";
import { canSkipTask, skippedDueDateKey } from "@/lib/utils";

function makeTask(overrides: Partial<Task> = {}): Task {
  return {
    id: "task-1",
    household_id: "house",
    room_id: null,
    room: null,
    title: "Water the plants",
    notes: null,
    category: "garden",
    status: "todo",
    priority: "medium",
    points: 10,
    duration_minutes: 10,
    frequency_interval: 1,
    frequency_unit: "week",
    frequency_weekday: null,
    frequency_monthday: null,
    due_date: "2026-12-26",
    last_completed_at: null,
    completed_at: null,
    completed_by: null,
    created_by: "user-1",
    created_at: "2026-12-01T12:00:00.000Z",
    updated_at: "2026-12-01T12:00:00.000Z",
    assignees: [],
    ...overrides,
  };
}

describe("skipping a task by its rhythm", () => {
  it("moves a weekly task one week forward from its actual due date", () => {
    const task = makeTask({
      frequency_interval: 1,
      frequency_unit: "week",
      due_date: "2026-12-26",
    });
    assert.equal(skippedDueDateKey(task, "2026-12-27"), "2027-01-02");
  });

  it("moves an every-3-days task three days forward from its due date", () => {
    const task = makeTask({
      frequency_interval: 3,
      frequency_unit: "day",
      due_date: "2026-12-26",
    });
    assert.equal(skippedDueDateKey(task, "2026-12-27"), "2026-12-29");
  });

  it("uses today when a recurring task has no due date", () => {
    const task = makeTask({
      frequency_interval: 1,
      frequency_unit: "day",
      due_date: null,
    });
    assert.equal(skippedDueDateKey(task, "2026-12-27"), "2026-12-28");
  });

  it("skips calendar months and years without drifting", () => {
    assert.equal(
      skippedDueDateKey(
        makeTask({
          frequency_interval: 1,
          frequency_unit: "month",
          due_date: "2026-01-31",
        }),
        "2026-01-31",
      ),
      "2026-02-28",
    );
    assert.equal(
      skippedDueDateKey(
        makeTask({
          frequency_interval: 1,
          frequency_unit: "month",
          due_date: "2028-01-31",
        }),
        "2028-01-31",
      ),
      "2028-02-29",
    );
    assert.equal(
      skippedDueDateKey(
        makeTask({
          frequency_interval: 1,
          frequency_unit: "year",
          due_date: "2028-02-29",
        }),
        "2028-02-29",
      ),
      "2029-02-28",
    );
  });

  it("handles fixed weekday and month-day rhythms", () => {
    assert.equal(
      skippedDueDateKey(
        makeTask({
          frequency_interval: 1,
          frequency_unit: "week",
          frequency_weekday: 5,
          due_date: "2026-12-25",
        }),
        "2026-12-27",
      ),
      "2027-01-01",
    );
    assert.equal(
      skippedDueDateKey(
        makeTask({
          frequency_interval: 2,
          frequency_unit: "week",
          frequency_weekday: 5,
          due_date: "2026-12-25",
        }),
        "2026-12-27",
      ),
      "2027-01-08",
    );
    assert.equal(
      skippedDueDateKey(
        makeTask({
          frequency_interval: 1,
          frequency_unit: "month",
          frequency_monthday: 31,
          due_date: "2026-02-28",
        }),
        "2026-02-28",
      ),
      "2026-03-31",
    );
  });

  it("does not offer skip for one-off tasks", () => {
    const oneOff = makeTask({
      frequency_interval: null,
      frequency_unit: null,
      due_date: "2026-12-26",
    });
    assert.equal(canSkipTask(oneOff), false);
    assert.equal(skippedDueDateKey(oneOff, "2026-12-27"), null);
  });
});
