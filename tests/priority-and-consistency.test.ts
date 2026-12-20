import { describe, it } from "node:test";
import assert from "node:assert/strict";
import type { Task } from "@/lib/types";
import {
  attentionLabel,
  buildShortlist,
  composeTaskNotes,
  dueMeta,
  expectedDueDateKey,
  fixedDayStatusLabel,
  nextTaskDueKey,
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

  it("updates status from the moved date while keeping its rhythm window", () => {
    const delayedVacuum = makeTask({
      id: "vacuum-delayed",
      title: "Vacuum",
      frequency_interval: 3,
      frequency_unit: "day",
      last_completed_at: daysAgoIso(6),
      due_date: dateOffset(1), // explicitly moved to tomorrow
    });

    const heat = taskHeat(delayedVacuum, REF);
    const meta = dueMeta(delayedVacuum, REF);

    assert.equal(expectedDueDateKey(delayedVacuum), dateOffset(1));
    assert.equal(heat.daysOverdue, 0);
    assert.equal(meta.overdue, false);
    // One day before a 3-day rhythm is warming up, not overdue.
    assert.equal(heat.label, "Coming Up");
    assert.ok(heat.score >= 20 && heat.score < 40);
  });

  it("hides a moved future task from Today until inside its rhythm window", () => {
    const mirrorTooEarly = makeTask({
      id: "mirror-early",
      title: "Clean bathroom mirror",
      frequency_interval: 1,
      frequency_unit: "week",
      last_completed_at: daysAgoIso(8),
      due_date: dateOffset(2), // weekly window opens 1 day before due
      duration_minutes: 10,
    });
    const mirrorReady = makeTask({
      ...mirrorTooEarly,
      id: "mirror-ready",
      due_date: dateOffset(1),
    });

    assert.equal(expectedDueDateKey(mirrorTooEarly), dateOffset(2));
    assert.equal(taskHeat(mirrorTooEarly, REF).daysOverdue, 0);

    const earlyShortlist = buildShortlist([mirrorTooEarly], undefined, 60, REF);
    assert.deepEqual(earlyShortlist.selected, []);

    const readyShortlist = buildShortlist([mirrorReady], undefined, 60, REF);
    assert.deepEqual(
      readyShortlist.selected.map((task) => task.id),
      ["mirror-ready"],
    );

    const plan = buildWeekPlan([mirrorTooEarly], WEEK_START, 60, REF);
    const today = plan.days.find((day) => day.isToday);
    assert.ok(!today?.planned.some((entry) => entry.task.id === "mirror-early"));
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

  it("hides future-rhythm jobs until their visibility window, then ranks by urgency", () => {
    const dailyOverdue = makeTask({
      id: "daily-overdue",
      title: "Dishes",
      frequency_interval: 1,
      frequency_unit: "day",
      due_date: dateOffset(-2),
      duration_minutes: 10,
    });
    const weeklyOverdue = makeTask({
      id: "weekly-overdue",
      title: "Clean bathroom",
      frequency_interval: 1,
      frequency_unit: "week",
      due_date: dateOffset(-2),
      duration_minutes: 10,
    });
    const dueToday = makeTask({
      id: "due-today",
      title: "Bath mats",
      frequency_interval: 1,
      frequency_unit: "week",
      due_date: dateOffset(0),
      duration_minutes: 10,
    });
    const future = makeTask({
      id: "future",
      title: "Deep clean oven",
      frequency_interval: 1,
      frequency_unit: "week",
      due_date: dateOffset(5),
      duration_minutes: 10,
    });
    const all = [future, dueToday, weeklyOverdue, dailyOverdue];

    const roomy = buildShortlist(all, undefined, 40, REF);
    assert.deepEqual(
      roomy.selected.map((task) => task.id),
      ["daily-overdue", "weekly-overdue", "due-today"],
    );
    assert.ok(
      !roomy.selected.some((task) => task.id === "future") &&
        !roomy.waiting.some((task) => task.id === "future"),
    );
    // A due-today job is not automatically ahead of genuinely urgent overdue work.
    assert.ok(
      roomy.selected.findIndex((task) => task.id === "weekly-overdue") <
        roomy.selected.findIndex((task) => task.id === "due-today"),
    );

    // Tight time decides how many fit, but nothing visible is silently dropped.
    const tight = buildShortlist(all, undefined, 10, REF);
    assert.deepEqual(tight.selected.map((task) => task.id), ["daily-overdue"]);
    assert.equal(tight.selected.length + tight.waiting.length, 3);
    assert.ok(tight.waiting.some((task) => task.id === "weekly-overdue"));
  });

  it("treats fixed-weekday jobs as commitments on their day and keeps missed ones visible", () => {
    const refWeekday = REF.getDay();
    const base = {
      frequency_interval: 1 as const,
      frequency_unit: "week" as const,
      due_date: dateOffset(0),
      duration_minutes: 15,
    };
    const flexibleToday = makeTask({ id: "flex-today", ...base });
    const fixedToday = makeTask({
      id: "fixed-today",
      ...base,
      frequency_weekday: refWeekday,
    });

    const fixedHeat = taskHeat(fixedToday, REF);
    assert.equal(fixedHeat.fixedDay, true);
    assert.equal(fixedHeat.onFixedDay, true);
    assert.equal(fixedHeat.missedFixedDay, false);
    assert.ok(taskPriority(fixedToday, REF) > taskPriority(flexibleToday, REF));
    assert.match(
      fixedDayStatusLabel(fixedToday, REF) ?? "",
      /Due today.*Must be done on/,
    );

    // Missed fixed day: stays overdue, keeps the fixed weekday, remains visible.
    const missedDate = dateOffset(-2);
    const missedWeekday = new Date(
      REF.getFullYear(),
      REF.getMonth(),
      REF.getDate() - 2,
    ).getDay();
    const missed = makeTask({
      id: "missed-fixed",
      title: "Put bins out",
      frequency_interval: 1,
      frequency_unit: "week",
      frequency_weekday: missedWeekday,
      due_date: missedDate,
      duration_minutes: 15,
    });
    const missedHeat = taskHeat(missed, REF);
    assert.equal(missedHeat.daysOverdue, 2);
    assert.equal(missedHeat.fixedDay, true);
    assert.equal(missedHeat.missedFixedDay, true);
    assert.equal(missedHeat.missedCycles, 1);
    assert.match(fixedDayStatusLabel(missed, REF) ?? "", /^Missed /);

    const shortlist = buildShortlist([missed], undefined, 120, REF);
    assert.ok(shortlist.selected.some((task) => task.id === "missed-fixed"));
    const plan = buildWeekPlan([missed], WEEK_START, 120, REF);
    assert.ok(
      plan.days
        .find((day) => day.isToday)
        ?.planned.some((entry) => entry.task.id === "missed-fixed"),
    );

    // The next occurrence keeps the same required weekday.
    const nextDue = nextTaskDueKey(missed, REF);
    assert.ok(nextDue);
    assert.equal(new Date(`${nextDue}T12:00:00`).getDay(), missedWeekday);
  });

  it("keeps fixed-day jobs on their designated day instead of balancing them elsewhere", () => {
    const tomorrowKey = dateOffset(1);
    const tomorrowWeekday = new Date(
      REF.getFullYear(),
      REF.getMonth(),
      REF.getDate() + 1,
    ).getDay();
    const fixedTomorrow = makeTask({
      id: "fixed-tomorrow",
      title: "School bags",
      frequency_interval: 1,
      frequency_unit: "week",
      frequency_weekday: tomorrowWeekday,
      due_date: tomorrowKey,
      duration_minutes: 15,
    });
    const flexibleTomorrow = makeTask({
      id: "flex-tomorrow",
      title: "Tidy hallway",
      frequency_interval: 1,
      frequency_unit: "week",
      due_date: tomorrowKey,
      duration_minutes: 15,
    });

    const plan = buildWeekPlan(
      [fixedTomorrow, flexibleTomorrow],
      WEEK_START,
      10,
      REF,
    );
    const fixedEntry = plan.days
      .flatMap((day) => day.planned)
      .find((entry) => entry.task.id === "fixed-tomorrow");
    assert.ok(fixedEntry);
    assert.equal(fixedEntry.moved, false);
    assert.equal(fixedEntry.task.frequency_weekday, tomorrowWeekday);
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
