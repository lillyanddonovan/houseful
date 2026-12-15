import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { taskHeat, daysBetween, toDateKey } from "@/lib/utils";
import type { Task } from "@/lib/types";

const REF = new Date(2026, 4, 15, 12, 0, 0, 0); // 2026-05-15
const iso = (d: Date) => d.toISOString();
const daysAgo = (n: number) => {
  const d = new Date(REF);
  d.setDate(d.getDate() - n);
  return iso(d);
};
const dateDaysAgo = (n: number) => {
  const d = new Date(REF);
  d.setDate(d.getDate() - n);
  return toDateKey(d);
};
const dateInDays = (n: number) => {
  const d = new Date(REF);
  d.setDate(d.getDate() + n);
  return toDateKey(d);
};

function task(overrides: Partial<Task> = {}): Task {
  return {
    id: "t1",
    household_id: "h1",
    room_id: null,
    room: null,
    title: "Test task",
    notes: null,
    category: "cleaning",
    status: "todo",
    priority: "medium",
    points: 10,
    duration_minutes: 10,
    frequency_interval: null,
    frequency_unit: null,
    frequency_weekday: null,
    frequency_monthday: null,
    due_date: null,
    last_completed_at: null,
    completed_at: null,
    completed_by: null,
    created_by: "m1",
    created_at: daysAgo(30),
    updated_at: daysAgo(30),
    assignees: [],
    ...overrides,
  };
}

describe("taskHeat - recurrence-proportional status", () => {
  it("daily task completed yesterday is due soon (not shiny green)", () => {
    const h = taskHeat(
      task({
        frequency_interval: 1,
        frequency_unit: "day",
        last_completed_at: daysAgo(1),
      }),
      REF,
    );
    assert.ok(h.score >= 40, `expected yellow+ score, got ${h.score} (${h.label})`);
    assert.notEqual(h.tone, "cool");
  });

  it("weekly task completed yesterday stays shiny green", () => {
    const h = taskHeat(
      task({
        frequency_interval: 1,
        frequency_unit: "week",
        last_completed_at: daysAgo(1),
      }),
      REF,
    );
    assert.ok(h.score < 20, `expected shiny green, got ${h.score} (${h.label})`);
    assert.equal(h.tone, "cool");
  });

  it("every-3-days task progresses by its own interval", () => {
    const fresh = taskHeat(task({ frequency_interval: 3, frequency_unit: "day", last_completed_at: daysAgo(0) }), REF);
    const mid = taskHeat(task({ frequency_interval: 3, frequency_unit: "day", last_completed_at: daysAgo(2) }), REF);
    const due = taskHeat(task({ frequency_interval: 3, frequency_unit: "day", last_completed_at: daysAgo(3) }), REF);
    const overdue = taskHeat(task({ frequency_interval: 3, frequency_unit: "day", last_completed_at: daysAgo(5) }), REF);
    assert.ok(fresh.score < 20, `fresh ${fresh.score}`);
    assert.ok(mid.score >= 20 && mid.score < 65, `mid ${mid.score} ${mid.label}`);
    assert.ok(due.score >= 40, `due ${due.score} ${due.label}`);
    assert.ok(overdue.score >= 85, `overdue ${overdue.score} ${overdue.label}`);
    assert.equal(overdue.tone, "critical");
  });

  it("monthly task completed yesterday stays shiny green", () => {
    const h = taskHeat(
      task({
        frequency_interval: 1,
        frequency_unit: "month",
        last_completed_at: daysAgo(1),
      }),
      REF,
    );
    assert.ok(h.score < 20, `expected shiny green, got ${h.score} (${h.label})`);
  });

  it("monthly task overdue by half a month is red/orange", () => {
    const h = taskHeat(
      task({
        frequency_interval: 1,
        frequency_unit: "month",
        last_completed_at: daysAgo(45),
      }),
      REF,
    );
    assert.ok(h.score >= 65, `expected overdue, got ${h.score} (${h.label})`);
  });

  it("uses due date as plan of record (proportional to cycle)", () => {
    const dueToday = taskHeat(
      task({ frequency_interval: 1, frequency_unit: "week", due_date: dateDaysAgo(0) }),
      REF,
    );
    const dueIn6 = taskHeat(
      task({ frequency_interval: 1, frequency_unit: "week", due_date: dateInDays(6) }),
      REF,
    );
    assert.ok(dueToday.score >= 40, `due today ${dueToday.score}`);
    assert.ok(dueIn6.score < 20, `due in 6 days ${dueIn6.score}`);
  });

  it("never-completed recurring task warms up from creation", () => {
    const h = taskHeat(
      task({
        frequency_interval: 1,
        frequency_unit: "week",
        last_completed_at: null,
        created_at: daysAgo(10),
        due_date: null,
      }),
      REF,
    );
    assert.ok(h.score >= 65, `expected overdue, got ${h.score} (${h.label})`);
  });

  it("completed task is always cool", () => {
    const h = taskHeat(task({ status: "done", frequency_interval: 1, frequency_unit: "day" }), REF);
    assert.equal(h.score, 0);
    assert.equal(h.tone, "cool");
  });
});
