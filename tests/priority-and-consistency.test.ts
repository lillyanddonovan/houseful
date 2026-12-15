import { describe, it } from "node:test";
import assert from "node:assert/strict";
import type { Task } from "@/lib/types";
import {
  attentionLabel,
  buildShortlist,
  composeTaskNotes,
  dueMeta,
  expectedDueDateKey,
  roomHeat,
  sortByHeat,
  sortByPriority,
  taskHeat,
  taskPriority,
  toDateKey,
} from "@/lib/utils";
import { buildWeekPlan } from "@/lib/calendar";

const REF = new Date(2026, 4, 15, 12, 0, 0, 0); // Fri 2026-05-15
const WEEK_START = new Date(2026, 4, 11, 12, 0, 0, 0); // Mon 2026-05-11

const daysAgoIso = (n: number) => {
  const d = new Date(REF);
  d.setDate(d.getDate() - n);
  return d.toISOString();
};

const dateOffset = (n: number) => {
  const d = new Date(REF);
  d.setDate(d.getDate() + n);
  return toDateKey(d);
};

function makeTask(overrides: Partial<Task> = {}): Task {
  return {
    id: overrides.id ?? "t1",
    household_id: "h1",
    room_id: null,
    room: null,
    title: "Test task",
    notes: null,
    category: "cleaning",
    status: "todo",
    priority: "medium",
    points: 10,
    duration_minutes: 15,
    frequency_interval: null,
    frequency_unit: null,
    frequency_weekday: null,
    frequency_monthday: null,
    due_date: null,
    last_completed_at: null,
    completed_at: null,
    completed_by: null,
    created_by: "m1",
    created_at: daysAgoIso(45),
    updated_at: daysAgoIso(45),
    assignees: [],
    ...overrides,
  };
}

describe("dynamic prioritization, recurrence, and status", () => {
  it("deteriorates faster for shorter recurrence intervals on the same elapsed days", () => {
    const daily = makeTask({
      id: "daily",
      frequency_interval: 1,
      frequency_unit: "day",
      last_completed_at: daysAgoIso(2),
    });
    const threeDay = makeTask({
      id: "three-day",
      frequency_interval: 3,
      frequency_unit: "day",
      last_completed_at: daysAgoIso(2),
    });
    const weekly = makeTask({
      id: "weekly",
      frequency_interval: 1,
      frequency_unit: "week",
      last_completed_at: daysAgoIso(2),
    });
    const monthly = makeTask({
      id: "monthly",
      frequency_interval: 1,
      frequency_unit: "month",
      last_completed_at: daysAgoIso(2),
    });

    const hDaily = taskHeat(daily, REF);
    const hThree = taskHeat(threeDay, REF);
    const hWeekly = taskHeat(weekly, REF);
    const hMonthly = taskHeat(monthly, REF);

    assert.ok(hDaily.score > hThree.score);
    assert.ok(hThree.score > hWeekly.score);
    assert.ok(hWeekly.score > hMonthly.score);
    assert.equal(hDaily.tone, "critical");
    assert.equal(hWeekly.tone, "cool");
    assert.equal(hMonthly.tone, "cool");
  });

  it("ranks neglected weekly/monthly tasks above recently due or slightly overdue daily tasks", () => {
    const dailyYesterday = makeTask({
      id: "daily-yesterday",
      title: "Dishes",
      frequency_interval: 1,
      frequency_unit: "day",
      last_completed_at: daysAgoIso(1),
      due_date: dateOffset(0),
    });
    const dailySlightlyOverdue = makeTask({
      id: "daily-1d-overdue",
      title: "Laundry",
      frequency_interval: 1,
      frequency_unit: "day",
      last_completed_at: daysAgoIso(2),
      due_date: dateOffset(-1),
    });
    const weeklySlightlyOverdue = makeTask({
      id: "weekly-1d-overdue",
      title: "Wipe mirrors",
      frequency_interval: 1,
      frequency_unit: "week",
      last_completed_at: daysAgoIso(8),
      due_date: dateOffset(-1),
    });
    const weeklyNeglected = makeTask({
      id: "weekly-neglected",
      title: "Clean bathroom",
      frequency_interval: 1,
      frequency_unit: "week",
      last_completed_at: daysAgoIso(21),
      due_date: dateOffset(-14),
    });
    const threeDayOverdue = makeTask({
      id: "three-day-overdue",
      title: "Vacuum",
      frequency_interval: 3,
      frequency_unit: "day",
      last_completed_at: daysAgoIso(4),
      due_date: dateOffset(-1),
    });

    const ranked = sortByPriority(
      [
        dailyYesterday,
        dailySlightlyOverdue,
        weeklySlightlyOverdue,
        weeklyNeglected,
        threeDayOverdue,
      ],
      REF,
    );

    assert.deepEqual(
      ranked.map((t) => t.id),
      [
        "weekly-neglected",
        "daily-1d-overdue",
        "three-day-overdue",
        "weekly-1d-overdue",
        "daily-yesterday",
      ],
    );
    assert.ok(
      taskPriority(weeklyNeglected, REF) > taskPriority(dailySlightlyOverdue, REF),
    );
    assert.ok(
      taskPriority(weeklySlightlyOverdue, REF) > taskPriority(dailyYesterday, REF),
    );
  });

  it("lets a specific due date trump the recurrence rhythm", () => {
    const delayedVacuum = makeTask({
      id: "vacuum-delayed",
      title: "Vacuum",
      frequency_interval: 3,
      frequency_unit: "day",
      last_completed_at: daysAgoIso(6), // rhythm would say due 3 days ago
      due_date: dateOffset(1), // moved to tomorrow
    });

    const heat = taskHeat(delayedVacuum, REF);
    const meta = dueMeta(delayedVacuum, REF);

    assert.equal(expectedDueDateKey(delayedVacuum), dateOffset(1));
    assert.equal(heat.daysOverdue, 0);
    assert.equal(meta.overdue, false);
    assert.ok(heat.score < 40);
  });

  it("uses the due date instead of a stored delayed note marker", () => {
    const neverDoneDelayed = makeTask({
      id: "never-done-delayed",
      frequency_interval: 1,
      frequency_unit: "week",
      last_completed_at: null,
      due_date: dateOffset(2),
      notes: composeTaskNotes("Check gutters", {
        delayedFromDue: dateOffset(-4),
      }),
    });

    const heat = taskHeat(neverDoneDelayed, REF);
    assert.equal(expectedDueDateKey(neverDoneDelayed), dateOffset(2));
    assert.equal(heat.daysOverdue, 0);
    assert.ok(heat.score < 40);
  });

  it("labels overdue dates without counting days", () => {
    const overdue = makeTask({ due_date: dateOffset(-3) });
    assert.equal(dueMeta(overdue, REF).label, "Overdue");
  });

  it("makes daily responsibilities available on each day of the week plan while keeping priority order", () => {
    const daily = makeTask({
      id: "daily-dishes",
      title: "Dishes",
      frequency_interval: 1,
      frequency_unit: "day",
      last_completed_at: daysAgoIso(1),
      due_date: dateOffset(0),
      duration_minutes: 10,
    });
    const weeklyNeglected = makeTask({
      id: "weekly-bath",
      title: "Bathrooms",
      frequency_interval: 1,
      frequency_unit: "week",
      last_completed_at: daysAgoIso(21),
      due_date: dateOffset(-14),
      duration_minutes: 20,
    });

    const plan = buildWeekPlan([daily, weeklyNeglected], WEEK_START, 120, REF);
    const todayIndex = plan.days.findIndex((d) => d.isToday);
    assert.ok(todayIndex >= 0);

    // Today has neglected weekly task ranked ahead of daily task
    assert.deepEqual(
      plan.days[todayIndex].planned.map((entry) => entry.task.id),
      ["weekly-bath", "daily-dishes"],
    );

    // Remaining days of the week also have the daily task available
    for (let i = todayIndex + 1; i < plan.days.length; i += 1) {
      assert.ok(
        plan.days[i].planned.some((entry) => entry.task.id === "daily-dishes"),
        `expected daily task on ${plan.days[i].key}`,
      );
    }
  });

  it("keeps status labels, colour tones, and priority ordering consistent across helpers", () => {
    const tasks = [
      makeTask({
        id: "a",
        frequency_interval: 1,
        frequency_unit: "day",
        last_completed_at: daysAgoIso(1),
      }),
      makeTask({
        id: "b",
        frequency_interval: 1,
        frequency_unit: "week",
        last_completed_at: daysAgoIso(14),
      }),
    ];

    const byHeat = sortByHeat(tasks, REF);
    const byPriority = sortByPriority(tasks, REF);
    const shortlist = buildShortlist(tasks, undefined, 120, REF);
    const room = roomHeat(tasks, REF);

    assert.deepEqual(
      byHeat.map((t) => t.id),
      byPriority.map((t) => t.id),
    );
    assert.deepEqual(
      shortlist.selected.map((t) => t.id),
      byPriority.map((t) => t.id),
    );
    assert.equal(room.hottest?.id, byPriority[0].id);

    for (const t of tasks) {
      const h = taskHeat(t, REF);
      assert.equal(h.label, attentionLabel(h.score));
    }
  });
});
