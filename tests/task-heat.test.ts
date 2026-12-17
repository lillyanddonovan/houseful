import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { taskHeat, taskPriority, toDateKey } from "@/lib/utils";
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
    // Two days late on a three-day rhythm is 0.67 of a cycle: moderate, not
    // the red urgent state a daily job reaches in the same time.
    assert.ok(overdue.score >= 65 && overdue.score < 85, `overdue ${overdue.score} ${overdue.label}`);
    assert.equal(overdue.tone, "hot");
    assert.equal(overdue.label, "A Little Behind");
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

  it("measures two days overdue differently for daily, 3-day, weekly and monthly rhythms", () => {
    const due = dateDaysAgo(2);
    const daily = task({
      id: "daily",
      frequency_interval: 1,
      frequency_unit: "day",
      due_date: due,
    });
    const everyThree = task({
      id: "three",
      frequency_interval: 3,
      frequency_unit: "day",
      due_date: due,
    });
    const weekly = task({
      id: "weekly",
      frequency_interval: 1,
      frequency_unit: "week",
      due_date: due,
    });
    const monthly = task({
      id: "monthly",
      frequency_interval: 1,
      frequency_unit: "month",
      due_date: due,
    });

    const dailyHeat = taskHeat(daily, REF);
    const threeHeat = taskHeat(everyThree, REF);
    const weeklyHeat = taskHeat(weekly, REF);
    const monthlyHeat = taskHeat(monthly, REF);

    assert.equal(dailyHeat.label, "Time to Get It Done");
    assert.equal(threeHeat.label, "A Little Behind");
    assert.equal(weeklyHeat.label, "A Little Behind");
    assert.equal(monthlyHeat.label, "A Little Behind");
    assert.ok(dailyHeat.score >= 85);
    assert.ok(threeHeat.score >= 65);
    assert.ok(weeklyHeat.score >= 65);
    assert.ok(monthlyHeat.score >= 65);

    assert.ok(dailyHeat.score > threeHeat.score);
    assert.ok(threeHeat.score > weeklyHeat.score);
    assert.ok(weeklyHeat.score > monthlyHeat.score);

    assert.ok(taskPriority(daily, REF) > taskPriority(everyThree, REF));
    assert.ok(taskPriority(everyThree, REF) > taskPriority(weekly, REF));
    assert.ok(taskPriority(weekly, REF) > taskPriority(monthly, REF));
  });

  it("escalates as more expected recurrence cycles are missed", () => {
    const weekly = (daysLate: number) =>
      task({
        frequency_interval: 1,
        frequency_unit: "week",
        due_date: dateDaysAgo(daysLate),
      });

    const oneDay = weekly(1);
    const oneCycle = weekly(7);
    const twoCycles = weekly(14);

    assert.ok(taskPriority(oneCycle, REF) > taskPriority(oneDay, REF));
    assert.ok(taskPriority(twoCycles, REF) > taskPriority(oneCycle, REF));
    assert.equal(taskHeat(oneDay, REF).missedCycles, 1);
    assert.equal(taskHeat(oneCycle, REF).missedCycles, 1);
    assert.equal(taskHeat(twoCycles, REF).missedCycles, 2);
    assert.equal(taskHeat(twoCycles, REF).label, "Time to Get It Done");
  });

  it("completed task is always cool", () => {
    const h = taskHeat(task({ status: "done", frequency_interval: 1, frequency_unit: "day" }), REF);
    assert.equal(h.score, 0);
    assert.equal(h.tone, "cool");
  });
});
