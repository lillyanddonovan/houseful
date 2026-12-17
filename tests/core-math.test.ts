import { describe, it } from "node:test";
import assert from "node:assert/strict";
import type { HouseholdMember, Task } from "@/lib/types";
import {
  buildShortlist,
  effectiveDuration,
  frequencyDays,
  taskHeat,
} from "@/lib/utils";
import { buildWeekPlan, taskAnchorKey } from "@/lib/calendar";

// A reference Monday so the week and "today" stay stable across runs.
const REFERENCE = new Date(2026, 4, 11, 12, 0, 0, 0); // Mon 11 May 2026
const WEEK_START = new Date(2026, 4, 11, 12, 0, 0, 0); // Mon 11 May 2026

const person = (id: string): HouseholdMember => ({
  id,
  household_id: "house",
  user_id: `user-${id}`,
  display_name: id,
  role: "adult",
  color: "#628B8D",
  emoji: "🙂",
  created_at: "2026-01-01T00:00:00.000Z",
});

function makeTask(overrides: Partial<Task> = {}): Task {
  return {
    id: overrides.id ?? `task-${Math.random().toString(36).slice(2)}`,
    household_id: "house",
    room_id: null,
    room: null,
    title: "A job",
    notes: null,
    category: "cleaning",
    status: "todo",
    priority: "medium",
    points: 10,
    duration_minutes: 30,
    frequency_interval: null,
    frequency_unit: null,
    due_date: null,
    last_completed_at: null,
    created_by: "user-me",
    completed_by: null,
    completed_at: null,
    created_at: "2026-05-01T09:00:00.000Z",
    updated_at: "2026-05-01T09:00:00.000Z",
    assignees: [],
    ...overrides,
  };
}

describe("frequencyDays", () => {
  it("converts each unit to days", () => {
    assert.equal(frequencyDays(1, "day"), 1);
    assert.equal(frequencyDays(3, "day"), 3);
    assert.equal(frequencyDays(1, "week"), 7);
    assert.equal(frequencyDays(2, "week"), 14);
    assert.equal(frequencyDays(1, "month"), 30.4375);
    assert.equal(frequencyDays(1, "year"), 365.25);
  });

  it("treats one-off jobs as having no cycle", () => {
    assert.equal(frequencyDays(null, "week"), null);
    assert.equal(frequencyDays(2, null), null);
  });
});

describe("effectiveDuration", () => {
  it("uses an explicit duration when present", () => {
    assert.equal(effectiveDuration(makeTask({ duration_minutes: 25 })), 25);
  });

  it("falls back to a points-based estimate, clamped", () => {
    assert.equal(effectiveDuration(makeTask({ duration_minutes: null, points: 10 })), 15);
    assert.equal(effectiveDuration(makeTask({ duration_minutes: null, points: 1 })), 5);
    assert.equal(effectiveDuration(makeTask({ duration_minutes: null, points: 1000 })), 120);
  });
});

describe("taskHeat", () => {
  it("is calm for a job completed today", () => {
    const heat = taskHeat(
      makeTask({
        frequency_interval: 1,
        frequency_unit: "week",
        last_completed_at: REFERENCE.toISOString(),
      }),
      REFERENCE,
    );
    assert.equal(heat.score, 0);
    assert.equal(heat.tone, "cool");
  });

  it("grows past its rhythm into overdue territory", () => {
    const created = new Date(REFERENCE);
    created.setDate(created.getDate() - 10);
    const heat = taskHeat(
      makeTask({
        frequency_interval: 1,
        frequency_unit: "week",
        last_completed_at: null,
        created_at: created.toISOString(),
      }),
      REFERENCE,
    );
    // 10 days elapsed on a 7-day cycle = 3 days overdue (43% over) => Orange/overdue.
    assert.equal(heat.tone, "hot");
    assert.equal(heat.daysOverdue, 3);
    assert.ok(heat.score >= 65);
  });

  it("respects an explicit due date when there is no rhythm", () => {
    const heat = taskHeat(
      makeTask({ due_date: "2026-05-08" }), // 3 days before the reference
      REFERENCE,
    );
    assert.equal(heat.daysOverdue, 3);
    assert.ok(heat.score >= 65);
  });

  it("keeps a scheduled job calm until its day", () => {
    const tomorrow = taskHeat(
      makeTask({
        due_date: "2026-05-12",
        frequency_interval: 1,
        frequency_unit: "week",
      }),
      REFERENCE,
    );
    const today = taskHeat(
      makeTask({
        due_date: "2026-05-11",
        frequency_interval: 1,
        frequency_unit: "week",
      }),
      REFERENCE,
    );

    assert.ok(tomorrow.score < 40);
    assert.ok(today.score >= 40); // due today = yellow (beginning to fall behind)
    assert.ok(today.score > tomorrow.score);
  });

  it("reports a snoozed job as calm", () => {
    const heat = taskHeat(
      makeTask({
        frequency_interval: 1,
        frequency_unit: "day",
        notes: "Deep clean the oven [[snooze:2099-01-01]]",
      }),
      REFERENCE,
    );
    assert.equal(heat.score, 0);
    assert.equal(heat.label, "Snoozed");
  });
});

describe("buildShortlist", () => {
  it("fills the window without going over and keeps the rest waiting", () => {
    const me = person("me");
    const short = makeTask({
      id: "short",
      title: "Short, urgent",
      duration_minutes: 10,
      assignees: [me],
    });
    const long = makeTask({
      id: "long",
      title: "Longer",
      duration_minutes: 20,
      assignees: [me],
    });

    const result = buildShortlist([short, long], me.id, 15);

    assert.equal(result.totalMinutes, 10);
    assert.deepEqual(
      result.selected.map((task) => task.id),
      ["short"],
    );
    assert.deepEqual(
      result.waiting.map((task) => task.id),
      ["long"],
    );
  });

  it("shows only the member's own jobs in My Tasks and skips snoozed ones", () => {
    const me = person("me");
    const mine = makeTask({
      id: "mine",
      duration_minutes: 10,
      assignees: [me],
    });
    const unclaimed = makeTask({
      id: "unclaimed",
      duration_minutes: 10,
      assignees: [],
    });
    const snoozed = makeTask({
      id: "snoozed",
      duration_minutes: 10,
      assignees: [me],
      notes: "[[snooze:2099-01-01]]",
    });

    const result = buildShortlist([mine, unclaimed, snoozed], me.id, 60);

    assert.deepEqual(
      result.selected.map((task) => task.id),
      ["mine"],
    );
  });

  it("includes unclaimed jobs when viewing All Household Tasks", () => {
    const me = person("me");
    const mine = makeTask({
      id: "mine",
      duration_minutes: 10,
      assignees: [me],
    });
    const unclaimed = makeTask({
      id: "unclaimed",
      duration_minutes: 10,
      assignees: [],
    });

    const result = buildShortlist([mine, unclaimed], undefined, 60);

    assert.deepEqual(
      result.selected.map((task) => task.id).sort(),
      ["mine", "unclaimed"],
    );
  });
});

describe("taskAnchorKey", () => {
  it("uses the earlier of a scheduled due date and a missed recurrence rhythm", () => {
    const key = taskAnchorKey(
      makeTask({
        due_date: "2026-05-15",
        frequency_interval: 1,
        frequency_unit: "week",
        last_completed_at: "2026-05-01T09:00:00.000Z",
      }),
    );
    assert.equal(key, "2026-05-08");
  });

  it("projects the next rhythm occurrence from the last completion", () => {
    const key = taskAnchorKey(
      makeTask({
        frequency_interval: 1,
        frequency_unit: "week",
        last_completed_at: "2026-05-06T09:00:00.000Z",
      }),
    );
    assert.equal(key, "2026-05-13");
  });

  it("has no anchor for a one-off with no due date", () => {
    assert.equal(taskAnchorKey(makeTask()), null);
  });
});

describe("buildWeekPlan", () => {
  it("rolls an overdue job onto today", () => {
    const overdue = makeTask({ id: "overdue", due_date: "2026-05-05" });
    const plan = buildWeekPlan([overdue], WEEK_START, 120, REFERENCE);

    assert.equal(plan.days[0].planned.length, 1);
    assert.equal(plan.days[0].planned[0].task.id, "overdue");
    assert.equal(plan.plannedCount, 1);
  });

  it("keeps future days within the daily cap", () => {
    const tasks = ["a", "b", "c"].map((id) =>
      makeTask({ id, due_date: "2026-05-12", duration_minutes: 30 }),
    );
    const plan = buildWeekPlan(tasks, WEEK_START, 60, REFERENCE);

    assert.equal(plan.totalMinutes, 90);
    assert.equal(plan.plannedCount, 3);
    assert.ok(plan.days.slice(1).every((day) => day.minutes <= 60));
    assert.equal(plan.days[1].planned.length, 2);
    assert.equal(plan.days[2].planned.length, 1);
  });

  it("keeps a task due today on today even when today is over budget", () => {
    const todayFull = makeTask({
      id: "today-full",
      due_date: "2026-05-11",
      duration_minutes: 60,
    });
    const movedToToday = makeTask({
      id: "moved-today",
      due_date: "2026-05-11",
      duration_minutes: 30,
    });
    const plan = buildWeekPlan([todayFull, movedToToday], WEEK_START, 60, REFERENCE);

    assert.deepEqual(
      plan.days[0].planned.map((entry) => entry.task.id).sort(),
      ["moved-today", "today-full"],
    );
    assert.equal(plan.days[1].planned.length, 0);
    assert.equal(plan.days[0].minutes, 90);
  });

  it("files completed jobs under the day they were finished", () => {
    const done = makeTask({
      id: "done",
      status: "done",
      completed_at: "2026-05-12T10:00:00.000Z",
    });
    const plan = buildWeekPlan([done], WEEK_START, 120, REFERENCE);

    assert.equal(plan.days[1].completed[0]?.id, "done");
    assert.equal(plan.plannedCount, 0);
  });

  it("lists jobs with no rhythm or due date as unscheduled", () => {
    const floating = makeTask({ id: "floating" });
    const plan = buildWeekPlan([floating], WEEK_START, 120, REFERENCE);

    assert.deepEqual(
      plan.unscheduled.map((task) => task.id),
      ["floating"],
    );
  });
});
