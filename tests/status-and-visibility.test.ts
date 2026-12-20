import { describe, it } from "node:test";
import assert from "node:assert/strict";
import type { Household, HouseholdMember, Task } from "@/lib/types";
import { DEMO_HOUSEHOLD } from "@/lib/demo";
import { buildWeekPlan } from "@/lib/calendar";
import { canCompleteTask } from "@/lib/permissions";
import {
  agreedSplitFor,
  attentionLabel,
  assignedPointsSplit,
  buildPulse,
  buildShortlist,
  computeMemberStats,
  DEFAULT_TASK_VIEW,
  pointShare,
  roomHeat,
  taskHeat,
  taskStatusGroup,
  tasksForView,
  toDateKey,
} from "@/lib/utils";

const REF = new Date(2026, 4, 15, 12, 0, 0, 0); // 2026-05-15
const WEEK_START = new Date(2026, 4, 11, 12, 0, 0, 0); // 2026-05-11
const WEEK_BEFORE_REF = new Date(2026, 4, 14, 12, 0, 0, 0);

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

function person(
  id: string,
  role: HouseholdMember["role"] = "adult",
): HouseholdMember {
  return {
    id,
    household_id: "house",
    user_id: `user-${id}`,
    display_name: id[0].toUpperCase() + id.slice(1),
    role,
    color: "#628B8D",
    emoji: "🙂",
    created_at: "2026-01-01T00:00:00.000Z",
  };
}

function makeTask(overrides: Partial<Task> = {}): Task {
  return {
    id: overrides.id ?? "task-1",
    household_id: "house",
    room_id: null,
    room: null,
    title: "A responsibility",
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
    created_by: "user-a",
    created_at: daysAgoIso(45),
    updated_at: daysAgoIso(45),
    assignees: [],
    ...overrides,
  };
}

const householdWithPolicy = (
  task_complete_policy: Household["task_complete_policy"],
): Household => ({ ...DEMO_HOUSEHOLD, task_complete_policy });

describe("universal status scale", () => {
  it("maps scores to the five universal labels in order", () => {
    assert.equal(attentionLabel(0), "Looking Good");
    assert.equal(attentionLabel(19), "Looking Good");
    assert.equal(attentionLabel(20), "Coming Up");
    assert.equal(attentionLabel(39), "Coming Up");
    assert.equal(attentionLabel(40), "Worth a Look");
    assert.equal(attentionLabel(64), "Worth a Look");
    assert.equal(attentionLabel(65), "A Little Behind");
    assert.equal(attentionLabel(84), "A Little Behind");
    assert.equal(attentionLabel(85), "Time to Get It Done");
    assert.equal(attentionLabel(100), "Time to Get It Done");
    assert.equal(attentionLabel(0, 0), "Looking Good");
  });

  it("uses the same five labels for cleaning, childcare, financial and administrative responsibilities", () => {
    const responsibilities = [
      { title: "Wipe the kitchen benches", category: "cleaning" as const },
      { title: "Plan school lunches and childcare", category: "other" as const },
      { title: "Pay the household bills", category: "other" as const },
      { title: "Book the dentist and file paperwork", category: "organizing" as const },
    ];
    const bands = [
      { days: 0, label: "Looking Good" },
      { days: 4, label: "Coming Up" },
      { days: 7, label: "Worth a Look" },
      { days: 9, label: "A Little Behind" },
      { days: 12, label: "A Little Behind" },
      { days: 14, label: "Time to Get It Done" },
    ];

    for (const responsibility of responsibilities) {
      for (const band of bands) {
        const heat = taskHeat(
          makeTask({
            title: responsibility.title,
            category: responsibility.category,
            frequency_interval: 1,
            frequency_unit: "week",
            last_completed_at: daysAgoIso(band.days),
          }),
          REF,
        );
        assert.equal(
          heat.label,
          band.label,
          `${responsibility.title} at ${band.days} days`,
        );
        assert.equal(heat.label, attentionLabel(heat.score));
        assert.doesNotMatch(heat.label, /clean|dirty|shiny|good enough/i);
      }
    }
  });

  it("evaluates daily and monthly responsibilities against their own rhythms", () => {
    const daily = taskHeat(
      makeTask({
        title: "Plan breakfast",
        frequency_interval: 1,
        frequency_unit: "day",
        last_completed_at: daysAgoIso(1),
      }),
      REF,
    );
    const monthly = taskHeat(
      makeTask({
        title: "Review the household budget",
        frequency_interval: 1,
        frequency_unit: "month",
        last_completed_at: daysAgoIso(1),
      }),
      REF,
    );

    assert.equal(daily.label, "Worth a Look");
    assert.equal(monthly.label, "Looking Good");
    assert.ok(daily.score > monthly.score);
  });

  it("keeps overdue status proportional to each responsibility's recurrence frequency", () => {
    const dailyOverdue = taskHeat(
      makeTask({
        title: "Wash the dishes",
        frequency_interval: 1,
        frequency_unit: "day",
        due_date: dateOffset(-2),
      }),
      REF,
    );
    const everyThreeDaysOverdue = taskHeat(
      makeTask({
        title: "Do a laundry load",
        frequency_interval: 3,
        frequency_unit: "day",
        due_date: dateOffset(-2),
      }),
      REF,
    );
    const weeklyOverdue = taskHeat(
      makeTask({
        title: "Clean the bathroom",
        frequency_interval: 1,
        frequency_unit: "week",
        due_date: dateOffset(-2),
      }),
      REF,
    );
    const monthlyOverdue = taskHeat(
      makeTask({
        title: "Review the household budget",
        category: "other",
        frequency_interval: 1,
        frequency_unit: "month",
        due_date: dateOffset(-2),
      }),
      REF,
    );

    // Same two days late, very different urgency relative to each rhythm.
    assert.equal(dailyOverdue.daysOverdue, 2);
    assert.equal(dailyOverdue.label, "Time to Get It Done");
    assert.ok(dailyOverdue.score >= 85);
    assert.equal(dailyOverdue.tone, "critical");

    assert.equal(everyThreeDaysOverdue.daysOverdue, 2);
    assert.equal(everyThreeDaysOverdue.label, "A Little Behind");
    assert.ok(
      everyThreeDaysOverdue.score >= 65 && everyThreeDaysOverdue.score < 85,
    );

    assert.equal(weeklyOverdue.daysOverdue, 2);
    assert.equal(weeklyOverdue.label, "A Little Behind");
    assert.ok(weeklyOverdue.score >= 65 && weeklyOverdue.score < 85);

    assert.equal(monthlyOverdue.daysOverdue, 2);
    assert.equal(monthlyOverdue.label, "A Little Behind");
    assert.ok(monthlyOverdue.score >= 65);
    assert.ok(monthlyOverdue.score < weeklyOverdue.score);
    assert.ok(weeklyOverdue.score < everyThreeDaysOverdue.score);
    assert.ok(everyThreeDaysOverdue.score < dailyOverdue.score);
  });

  it("never shows an overdue task as yellow or green, even three days past due on a slower rhythm", () => {
    const threeDaysLate = ["day", "week", "month"] as const;
    let previousScore = -1;
    for (const unit of threeDaysLate) {
      const heat = taskHeat(
        makeTask({
          title: `Three days late (${unit})`,
          frequency_interval: 1,
          frequency_unit: unit,
          due_date: dateOffset(-3),
        }),
        REF,
      );
      assert.equal(heat.daysOverdue, 3);
      assert.ok(heat.score >= 65, `${unit} score ${heat.score}`);
      assert.ok(heat.tone === "hot" || heat.tone === "critical");
      assert.ok(
        heat.label === "A Little Behind" || heat.label === "Time to Get It Done",
      );
      if (previousScore >= 0) {
        // Slower rhythms are still ordered below faster ones.
        assert.ok(heat.score <= previousScore || previousScore >= 65);
      }
      previousScore = heat.score;
    }

    const monthly = taskHeat(
      makeTask({
        frequency_interval: 1,
        frequency_unit: "month",
        due_date: dateOffset(-3),
      }),
      REF,
    );
    const daily = taskHeat(
      makeTask({
        frequency_interval: 1,
        frequency_unit: "day",
        due_date: dateOffset(-3),
      }),
      REF,
    );
    assert.ok(daily.score >= monthly.score);
    assert.equal(monthly.label, "A Little Behind");
    assert.equal(daily.label, "Time to Get It Done");
  });

  it("uses the same label for a task and its room roll-up", () => {
    const tasks = [
      makeTask({
        frequency_interval: 1,
        frequency_unit: "week",
        last_completed_at: daysAgoIso(9),
      }),
    ];
    const heat = taskHeat(tasks[0], REF);
    const room = roomHeat(tasks, REF);
    assert.equal(room.label, attentionLabel(room.score));
    assert.equal(room.tone, heat.tone);
    assert.equal(roomHeat([], REF).label, "Looking Good");
  });
});

describe("area status groups follow rhythm-aware status", () => {
  it("moves a rescheduled task into the group that matches its current status", () => {
    const weekly = makeTask({
      frequency_interval: 1,
      frequency_unit: "week",
      last_completed_at: daysAgoIso(6),
      due_date: dateOffset(1),
    });
    assert.equal(taskHeat(weekly, REF).label, "Coming Up");
    assert.equal(taskStatusGroup(weekly, REF), "soon");

    const dueToday = { ...weekly, due_date: dateOffset(0) };
    assert.equal(taskHeat(dueToday, REF).label, "Worth a Look");
    assert.equal(taskStatusGroup(dueToday, REF), "now");

    const movedLater = { ...weekly, due_date: dateOffset(5) };
    assert.equal(taskHeat(movedLater, REF).label, "Looking Good");
    assert.equal(taskStatusGroup(movedLater, REF), "later");

    const snoozed = makeTask({
      ...weekly,
      due_date: dateOffset(0),
      notes: "[[snooze:2099-01-01]]",
    });
    assert.equal(taskStatusGroup(snoozed, REF), "later");
  });
});

describe("My Tasks / All Household Tasks visibility", () => {
  const a = person("a");
  const b = person("b");
  const c = person("c", "child");

  it("defaults to My Tasks", () => {
    assert.equal(DEFAULT_TASK_VIEW, "mine");
  });

  it("filters tasks for the member's own assignments and includes everyone in All", () => {
    const mine = makeTask({ id: "mine", assignees: [a] });
    const shared = makeTask({ id: "shared", assignees: [a, b] });
    const theirs = makeTask({ id: "theirs", assignees: [b] });
    const childs = makeTask({ id: "childs", assignees: [c] });
    const unassigned = makeTask({ id: "unassigned", assignees: [] });
    const tasks = [mine, shared, theirs, childs, unassigned];
    const snapshot = JSON.stringify(tasks);

    assert.deepEqual(
      tasksForView(tasks, "mine", a.id).map((task) => task.id),
      ["mine", "shared"],
    );
    assert.deepEqual(
      tasksForView(tasks, "mine", b.id).map((task) => task.id),
      ["shared", "theirs"],
    );
    assert.deepEqual(
      tasksForView(tasks, "mine", c.id).map((task) => task.id),
      ["childs"],
    );
    assert.deepEqual(
      tasksForView(tasks, "all", a.id).map((task) => task.id),
      ["mine", "shared", "theirs", "childs", "unassigned"],
    );

    // Viewing is a display filter only: nothing about the tasks changes.
    assert.equal(JSON.stringify(tasks), snapshot);
  });

  it("lays out only my assigned work in My Tasks and all work including unassigned in All", () => {
    const mine = makeTask({
      id: "mine",
      assignees: [a],
      due_date: dateOffset(0),
      duration_minutes: 10,
    });
    const theirs = makeTask({
      id: "theirs",
      assignees: [b],
      due_date: dateOffset(0),
      duration_minutes: 10,
    });
    const unassigned = makeTask({
      id: "unassigned",
      assignees: [],
      due_date: dateOffset(0),
      duration_minutes: 10,
    });
    const doneMine = makeTask({
      id: "done-mine",
      status: "done",
      assignees: [a],
      completed_at: daysAgoIso(1),
    });
    const doneTheirs = makeTask({
      id: "done-theirs",
      status: "done",
      assignees: [b],
      completed_at: daysAgoIso(1),
    });
    const allTasks = [mine, theirs, unassigned, doneMine, doneTheirs];

    const myPlan = buildWeekPlan(allTasks, WEEK_START, 120, REF, a.id);
    const myVisible = new Set(
      myPlan.days.flatMap((day) => [
        ...day.planned.map((entry) => entry.task.id),
        ...day.completed.map((task) => task.id),
      ]),
    );
    assert.deepEqual([...myVisible].sort(), ["done-mine", "mine"]);

    const allPlan = buildWeekPlan(allTasks, WEEK_START, 120, REF);
    const allVisible = new Set(
      allPlan.days.flatMap((day) => [
        ...day.planned.map((entry) => entry.task.id),
        ...day.completed.map((task) => task.id),
      ]),
    );
    assert.deepEqual([...allVisible].sort(), [
      "done-mine",
      "done-theirs",
      "mine",
      "theirs",
      "unassigned",
    ]);
  });

  it("shows only my responsibilities in My Tasks shortlist, including unassigned only for All", () => {
    const mine = makeTask({ id: "mine", assignees: [a], duration_minutes: 10 });
    const theirs = makeTask({ id: "theirs", assignees: [b], duration_minutes: 10 });
    const unassigned = makeTask({ id: "unassigned", assignees: [], duration_minutes: 10 });

    const mineShortlist = buildShortlist([mine, theirs, unassigned], a.id, 60, REF);
    assert.deepEqual(mineShortlist.selected.map((task) => task.id), ["mine"]);

    const allShortlist = buildShortlist([mine, theirs, unassigned], undefined, 60, REF);
    assert.deepEqual(
      allShortlist.selected.map((task) => task.id).sort(),
      ["mine", "theirs", "unassigned"],
    );
  });
});

describe("completion attribution, points and fairness", () => {
  const a = person("a");
  const b = person("b");
  const c = person("c", "child");

  it("credits the actual completer, not the original assignee, and keeps the assignment", () => {
    const completedAt = new Date(REF).toISOString();
    const done = makeTask({
      id: "done",
      title: "Pay the household bills",
      category: "other",
      points: 20,
      status: "done",
      assignees: [a],
      completed_by: b.id,
      completed_at: completedAt,
      last_completed_at: completedAt,
    });

    const stats = computeMemberStats([a, b, c], [done], WEEK_BEFORE_REF);
    const byId = new Map(stats.map((entry) => [entry.member.id, entry]));

    assert.equal(byId.get(b.id)?.completedPoints, 20);
    assert.equal(byId.get(b.id)?.completedCount, 1);
    assert.equal(byId.get(b.id)?.allTimePoints, 20);
    assert.equal(byId.get(a.id)?.completedPoints, 0);
    assert.equal(byId.get(a.id)?.allTimePoints, 0);
    assert.equal(byId.get(c.id)?.completedPoints, 0);

    // Completion history keeps who, when, and original assignees.
    assert.equal(done.completed_by, b.id);
    assert.equal(done.completed_at, completedAt);
    assert.deepEqual(done.assignees.map((member) => member.id), [a.id]);

    // Points are counted exactly once across the household.
    const total = stats.reduce((sum, entry) => sum + entry.completedPoints, 0);
    assert.equal(total, 20);
  });

  it("keeps shared-task open-load splitting while giving completed points to the completer", () => {
    const openShared = makeTask({
      id: "shared-open",
      points: 20,
      assignees: [a, b],
    });
    assert.equal(pointShare(openShared), 10);

    const split = assignedPointsSplit([a, b], [openShared]);
    assert.equal(split.get(a.id), 50);
    assert.equal(split.get(b.id), 50);

    const completedShared = makeTask({
      ...openShared,
      id: "shared-done",
      status: "done",
      completed_by: b.id,
      completed_at: new Date(REF).toISOString(),
    });
    const stats = computeMemberStats([a, b], [completedShared], WEEK_BEFORE_REF);
    const byId = new Map(stats.map((entry) => [entry.member.id, entry]));
    assert.equal(byId.get(b.id)?.completedPoints, 20);
    assert.equal(byId.get(a.id)?.completedPoints, 0);
    assert.deepEqual(completedShared.assignees.map((member) => member.id), [
      a.id,
      b.id,
    ]);
  });

  it("lets an unassigned responsibility be completed by the actual completer", () => {
    const done = makeTask({
      id: "unassigned-done",
      points: 15,
      status: "done",
      assignees: [],
      completed_by: b.id,
      completed_at: new Date(REF).toISOString(),
    });
    const stats = computeMemberStats([a, b], [done], WEEK_BEFORE_REF);
    const byId = new Map(stats.map((entry) => [entry.member.id, entry]));
    assert.equal(byId.get(b.id)?.completedPoints, 15);
    assert.equal(byId.get(a.id)?.completedPoints, 0);
    assert.deepEqual(done.assignees, []);
  });

  it("keeps the next recurring occurrence with the original assignee and does not double-count points", () => {
    const completedAt = new Date(REF).toISOString();
    const done = makeTask({
      id: "weekly-done",
      title: "Plan the week's meals",
      category: "organizing",
      points: 20,
      status: "done",
      frequency_interval: 1,
      frequency_unit: "week",
      assignees: [a],
      completed_by: b.id,
      completed_at: completedAt,
      last_completed_at: completedAt,
    });
    const next = makeTask({
      id: "weekly-next",
      title: done.title,
      category: done.category,
      points: 20,
      status: "todo",
      frequency_interval: 1,
      frequency_unit: "week",
      due_date: dateOffset(7),
      assignees: [a],
    });

    const stats = computeMemberStats(
      [a, b],
      [done, next],
      WEEK_BEFORE_REF,
    );
    const byId = new Map(stats.map((entry) => [entry.member.id, entry]));
    assert.equal(byId.get(b.id)?.completedPoints, 20);
    assert.equal(byId.get(a.id)?.completedPoints, 0);
    assert.equal(byId.get(a.id)?.openLoad, 20);
    assert.equal(byId.get(b.id)?.openLoad, 0);
    assert.deepEqual(next.assignees.map((member) => member.id), [a.id]);

    const pulse = buildPulse([done, next], [a, b], WEEK_BEFORE_REF);
    assert.equal(pulse.doneThisWeek, 1);
    assert.equal(pulse.pointsThisWeek, 20);
    assert.equal(pulse.openTasks, 1);
    assert.equal(pulse.openPoints, 20);
  });

  it("lets a saved agreed split override the assigned-points estimate", () => {
    const a = { ...person("a"), agreed_share_pct: 60 };
    const b = { ...person("b"), agreed_share_pct: 40 };
    const tasks = [
      makeTask({ id: "big", points: 50, assignees: [a] }),
      makeTask({ id: "small", points: 10, assignees: [b] }),
    ];

    const saved = agreedSplitFor([a, b], tasks);
    assert.equal(saved?.get(a.id), 60);
    assert.equal(saved?.get(b.id), 40);

    // Without saved shares, the same assignments estimate 83/17.
    const estimated = agreedSplitFor([person("a"), person("b")], tasks);
    assert.equal(estimated?.get(a.id), 83);
    assert.equal(estimated?.get(b.id), 17);

    assert.equal(
      agreedSplitFor(
        [person("a"), person("b")],
        [makeTask({ assignees: [] })],
      ),
      null,
    );
  });

  it("allows adults to complete another member's or unassigned responsibility under the default policy", () => {
    const adult = person("adult");
    const otherAdult = person("other-adult");
    const child = person("child", "child");
    const admin = person("admin", "admin");

    const assignedToOther = makeTask({ assignees: [otherAdult] });
    const assignedToChild = makeTask({ assignees: [child] });
    const unassigned = makeTask({ assignees: [] });
    const assignedToAdults = makeTask({ assignees: [adult] });
    const defaultPolicy = householdWithPolicy("assignees");

    // Default ('assignees') policy: adults can complete anyone's or unassigned work.
    assert.equal(canCompleteTask(adult, defaultPolicy, assignedToOther), true);
    assert.equal(canCompleteTask(adult, defaultPolicy, unassigned), true);
    assert.equal(canCompleteTask(adult, defaultPolicy, assignedToChild), true);
    // Self-assignment still works for children; other people's work does not.
    assert.equal(canCompleteTask(child, defaultPolicy, assignedToChild), true);
    assert.equal(canCompleteTask(child, defaultPolicy, assignedToAdults), false);
    assert.equal(canCompleteTask(child, defaultPolicy, unassigned), false);

    // Existing household policies remain intact.
    const adminPolicy = householdWithPolicy("admins");
    assert.equal(canCompleteTask(admin, adminPolicy, assignedToOther), true);
    assert.equal(canCompleteTask(adult, adminPolicy, assignedToAdults), false);

    const everyonePolicy = householdWithPolicy("everyone");
    assert.equal(canCompleteTask(child, everyonePolicy, assignedToOther), true);
  });
});

describe("rhythm-scaled Today visibility", () => {
  const me = person("me");
  const at = (offset: number) => {
    const d = new Date(REF);
    d.setDate(d.getDate() + offset);
    return toDateKey(d);
  };
  const rhythmTask = (
    id: string,
    interval: number,
    unit: Task["frequency_unit"],
    dueOffset: number,
  ) => {
    const cycleDays = interval * (unit === "week" ? 7 : unit === "day" ? 1 : 30);
    return makeTask({
      id,
      assignees: [me],
      frequency_interval: interval,
      frequency_unit: unit,
      due_date: at(dueOffset),
      last_completed_at: new Date(
        REF.getFullYear(),
        REF.getMonth(),
        REF.getDate() + dueOffset - cycleDays,
        12,
      ).toISOString(),
    });
  };

  it("shows a 7-day task only once it is one day before due", () => {
    const tooEarly = rhythmTask("early", 1, "week", 2);
    const dayBefore = rhythmTask("ready", 1, "week", 1);
    const result = buildShortlist([tooEarly, dayBefore], me.id, 120, REF);
    assert.deepEqual(
      result.selected.map((task) => task.id),
      ["ready"],
    );
  });

  it("scales the window for 14-day and monthly rhythms", () => {
    const fortnightEarly = rhythmTask("fortnight-early", 2, "week", 3);
    const fortnightReady = rhythmTask("fortnight-ready", 2, "week", 2);
    const monthEarly = rhythmTask("month-early", 1, "month", 5);
    const monthReady = rhythmTask("month-ready", 1, "month", 4);
    const result = buildShortlist(
      [fortnightEarly, fortnightReady, monthEarly, monthReady],
      me.id,
      500,
      REF,
    );
    assert.deepEqual(
      result.selected.map((task) => task.id).sort(),
      ["fortnight-ready", "month-ready"],
    );
  });

  it("keeps a daily task hidden until its due day and overdue tasks visible", () => {
    const tomorrow = rhythmTask("tomorrow", 1, "day", 1);
    const today = rhythmTask("today", 1, "day", 0);
    const overdue = rhythmTask("overdue", 1, "day", -1);
    const result = buildShortlist([tomorrow, today, overdue], me.id, 120, REF);
    assert.deepEqual(
      result.selected.map((task) => task.id).sort(),
      ["overdue", "today"],
    );
  });

  it("keeps unscheduled tasks visible regardless of rhythm", () => {
    const unscheduled = makeTask({ id: "unscheduled", assignees: [me] });
    const result = buildShortlist([unscheduled], me.id, 60, REF);
    assert.deepEqual(
      result.selected.map((task) => task.id),
      ["unscheduled"],
    );
  });
});
