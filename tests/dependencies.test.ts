import { describe, it } from "node:test";
import assert from "node:assert/strict";
import type { HouseholdMember, Task } from "@/lib/types";
import {
  blockingDependencyTasks,
  buildShortlist,
  cleanNotes,
  composeTaskNotes,
  dependencyIds,
  isTaskBlocked,
  sortByPriorityWithDependencies,
  taskDependencyTasks,
} from "@/lib/utils";

const iso = "2026-05-15T12:00:00.000Z";
const REF = new Date(2026, 4, 15, 12, 0, 0, 0); // Fri 2026-05-15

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

function task(id: string, overrides: Partial<Task> = {}): Task {
  return {
    id,
    household_id: "house",
    room_id: null,
    room: null,
    title: id,
    notes: null,
    category: "other",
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
    created_at: iso,
    updated_at: iso,
    assignees: [],
    ...overrides,
  };
}

describe("task dependencies", () => {
  it("stores dependency ids in a hidden notes marker while keeping clean notes readable", () => {
    const notes = composeTaskNotes("Put the shopping away", {
      dependsOn: ["task-shop", "task-shop", "task-bins"],
      shareToFeed: false,
    });
    assert.ok(notes);
    // Existing feed setting is preserved alongside dependencies.
    assert.deepEqual(dependencyIds(notes), ["task-shop", "task-bins"]);
    assert.equal(cleanNotes(notes), "Put the shopping away");
    assert.doesNotMatch(cleanNotes(notes) ?? "", /after:/);
  });

  it("cleans up an existing dependency marker when composing notes again", () => {
    const first = composeTaskNotes("Mop the kitchen", {
      dependsOn: ["vacuum"],
    });
    const second = composeTaskNotes(first, { dependsOn: [] });
    assert.deepEqual(dependencyIds(second), []);
    assert.equal(cleanNotes(second), "Mop the kitchen");
  });

  it("finds prerequisite tasks and blocks completion until they are done", () => {
    const shopping = task("shopping", { title: "Grocery shopping" });
    const bins = task("bins", { title: "Put bins out", status: "done" });
    const putAway = task("put-away", {
      title: "Put groceries away",
      notes: composeTaskNotes(null, { dependsOn: ["shopping", "bins"] }),
    });
    const all = [shopping, bins, putAway];

    assert.deepEqual(
      taskDependencyTasks(putAway, all).map((item) => item.id),
      ["shopping", "bins"],
    );
    assert.deepEqual(
      blockingDependencyTasks(putAway, all).map((item) => item.id),
      ["shopping"],
    );
    assert.equal(isTaskBlocked(putAway, all), true);

    const shoppingDone = { ...shopping, status: "done" as const };
    assert.equal(
      isTaskBlocked(putAway, [shoppingDone, bins, putAway]),
      false,
    );
  });

  it("ignores missing dependency ids and treats completed tasks as unblocked", () => {
    const orphan = task("orphan", {
      notes: composeTaskNotes(null, { dependsOn: ["missing-id"] }),
    });
    assert.deepEqual(blockingDependencyTasks(orphan, []), []);
    assert.equal(isTaskBlocked(orphan, [orphan]), false);

    const done = task("done", {
      status: "done",
      notes: composeTaskNotes(null, { dependsOn: ["open-task"] }),
    });
    const open = task("open-task");
    assert.equal(isTaskBlocked(done, [done, open]), false);
  });

  it("puts a prerequisite before the job that waits for it in the shortlist", () => {
    const me = person("me");
    // The dependent job is more urgent than its prerequisite, so priority
    // alone would put it first.
    const shopping = task("shopping", {
      title: "Grocery shopping",
      duration_minutes: 20,
      due_date: "2026-05-14",
      assignees: [me],
    });
    const putAway = task("put-away", {
      title: "Put groceries away",
      duration_minutes: 10,
      due_date: "2026-05-01",
      notes: composeTaskNotes(null, { dependsOn: ["shopping"] }),
      assignees: [me],
    });

    const shortlist = buildShortlist([putAway, shopping], me.id, 60, REF);
    assert.deepEqual(
      shortlist.selected.map((item) => item.id),
      ["shopping", "put-away"],
    );
    assert.deepEqual(
      sortByPriorityWithDependencies([putAway, shopping], REF).map(
        (item) => item.id,
      ),
      ["shopping", "put-away"],
    );
  });

  it("shows only the prerequisite when both jobs do not fit in the time window", () => {
    const me = person("me");
    const shopping = task("shopping", {
      title: "Grocery shopping",
      duration_minutes: 20,
      due_date: "2026-05-14",
      assignees: [me],
    });
    const putAway = task("put-away", {
      title: "Put groceries away",
      duration_minutes: 10,
      due_date: "2026-05-01",
      notes: composeTaskNotes(null, { dependsOn: ["shopping"] }),
      assignees: [me],
    });

    const shortlist = buildShortlist([putAway, shopping], me.id, 25, REF);
    assert.deepEqual(
      shortlist.selected.map((item) => item.id),
      ["shopping"],
    );
    assert.deepEqual(
      shortlist.waiting.map((item) => item.id),
      ["put-away"],
    );

    const tiny = buildShortlist([putAway, shopping], me.id, 15, REF);
    assert.deepEqual(tiny.selected, []);
  });

  it("keeps a dependent job off the list when its prerequisite is not in the view", () => {
    const me = person("me");
    const other = person("other");
    const shopping = task("shopping", {
      title: "Grocery shopping",
      duration_minutes: 20,
      due_date: "2026-05-14",
      assignees: [other],
    });
    const putAway = task("put-away", {
      title: "Put groceries away",
      duration_minutes: 10,
      due_date: "2026-05-01",
      notes: composeTaskNotes(null, { dependsOn: ["shopping"] }),
      assignees: [me],
    });

    const mine = buildShortlist([putAway, shopping], me.id, 60, REF);
    assert.deepEqual(mine.selected, []);

    // In the whole-house view both can appear, prerequisite first.
    const all = buildShortlist([putAway, shopping], undefined, 60, REF);
    assert.deepEqual(
      all.selected.map((item) => item.id),
      ["shopping", "put-away"],
    );
  });

  it("keeps a dependent job off the list when its prerequisite is snoozed", () => {
    const me = person("me");
    const shopping = task("shopping", {
      title: "Grocery shopping",
      duration_minutes: 20,
      due_date: "2026-05-14",
      notes: composeTaskNotes(null, { snoozedUntil: "2099-01-01" }),
      assignees: [me],
    });
    const putAway = task("put-away", {
      title: "Put groceries away",
      duration_minutes: 10,
      due_date: "2026-05-01",
      notes: composeTaskNotes(null, { dependsOn: ["shopping"] }),
      assignees: [me],
    });

    const shortlist = buildShortlist([putAway, shopping], me.id, 60, REF);
    assert.deepEqual(shortlist.selected, []);
  });
});
