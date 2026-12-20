import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  copyDrafts,
  copyName,
  requiresEveryMemberJob,
  roomNameConflicts,
  type DraftTask,
} from "@/lib/room-setup";
import { suggestionForKey } from "@/lib/room-catalog";
import { safeReturnTo, withQuery } from "@/lib/return-to";

function draft(overrides: Partial<DraftTask> = {}): DraftTask {
  return {
    id: "k::0::Wipe",
    roomKey: "k",
    title: "Wipe",
    notes: null,
    category: "cleaning",
    points: 10,
    durationMinutes: 10,
    interval: 1,
    unit: "week",
    selected: true,
    state: 60,
    ...overrides,
  };
}

describe("requiresEveryMemberJob", () => {
  it("applies only before the household finishes its first setup", () => {
    assert.equal(requiresEveryMemberJob({ setup_completed_at: null }), true);
    assert.equal(
      requiresEveryMemberJob({ setup_completed_at: "2026-01-01T00:00:00Z" }),
      false,
    );
  });
});

describe("copyDrafts", () => {
  it("never keeps the source task id, so saving creates new jobs", () => {
    const source = [
      draft({ id: "existing-task-1", taskId: "task-1" }),
      draft({ id: "existing-task-2", title: "Scrub", taskId: "task-2" }),
    ];
    const copy = copyDrafts(source, {}, "copy-a");

    assert.equal(copy.tasks.length, 2);
    for (const task of copy.tasks) {
      assert.equal(task.taskId, undefined);
      assert.equal(task.roomKey, "copy-a");
    }
    assert.notEqual(copy.tasks[0].id, copy.tasks[1].id);
  });

  it("carries assignments onto the copied job ids", () => {
    const source = [
      draft({ id: "a::0::Wipe" }),
      draft({ id: "a::1::Scrub", title: "Scrub" }),
    ];
    const copy = copyDrafts(
      source,
      { "a::0::Wipe": ["m1", "m2"], "a::1::Scrub": [] },
      "copy-a",
    );
    const wipe = copy.tasks[0].id;
    assert.deepEqual(copy.assignments[wipe], ["m1", "m2"]);
    assert.equal(copy.assignments[copy.tasks[1].id], undefined);
  });

  it("gives an independent copy: editing the copy leaves the source alone", () => {
    const source = [draft({ interval: 1, unit: "week" })];
    const sourceAssignments = { "k::0::Wipe": ["m1"] };
    const copy = copyDrafts(source, sourceAssignments, "copy-a");

    copy.tasks[0].interval = 3;
    copy.tasks[0].unit = "month";
    copy.assignments[copy.tasks[0].id].push("m2");

    assert.equal(source[0].interval, 1);
    assert.equal(source[0].unit, "week");
    assert.deepEqual(sourceAssignments["k::0::Wipe"], ["m1"]);
  });

  it("keeps the copied job's own rhythm and points", () => {
    const copy = copyDrafts(
      [draft({ interval: 2, unit: "day", points: 25 })],
      {},
      "copy-a",
    );
    assert.equal(copy.tasks[0].interval, 2);
    assert.equal(copy.tasks[0].unit, "day");
    assert.equal(copy.tasks[0].points, 25);
  });
});

describe("roomNameConflicts", () => {
  const saved = [
    { id: "bath-1", name: "Bathroom" },
    { id: "kit-1", name: "Kitchen" },
  ];

  it("flags a new area that reuses a saved area's name", () => {
    const conflicts = roomNameConflicts(
      [{ key: "new", name: "Bathroom" }],
      saved,
    );
    assert.deepEqual([...conflicts], ["new"]);
  });

  it("does not flag an existing area keeping its own name", () => {
    const conflicts = roomNameConflicts(
      [{ key: "bath", name: "bathroom ", existingRoomId: "bath-1" }],
      saved,
    );
    assert.equal(conflicts.size, 0);
  });

  it("flags an existing area renamed to another saved area's name", () => {
    const conflicts = roomNameConflicts(
      [{ key: "bath", name: "Kitchen", existingRoomId: "bath-1" }],
      saved,
    );
    assert.deepEqual([...conflicts], ["bath"]);
  });

  it("flags two areas in the same setup that share a name", () => {
    const conflicts = roomNameConflicts(
      [
        { key: "one", name: "Bathroom 2" },
        { key: "two", name: "bathroom 2" },
      ],
      saved,
    );
    assert.deepEqual([...conflicts].sort(), ["one", "two"]);
  });
});

describe("copyName", () => {
  it("names copies in sequence without clashing", () => {
    const taken = new Set(["bathroom"]);
    assert.equal(copyName("Bathroom", taken), "Bathroom (copy)");
    taken.add("bathroom (copy)");
    assert.equal(copyName("Bathroom", taken), "Bathroom (copy 2)");
  });
});

describe("two areas of the same type", () => {
  it("editing one copied area never changes the other", () => {
    const first = copyDrafts(
      [draft({ id: "bath-a::0::Clean", roomKey: "bath-a", title: "Clean" })],
      { "bath-a::0::Clean": ["m1"] },
      "bath-b",
    );
    const original = [
      draft({ id: "bath-a::0::Clean", roomKey: "bath-a", title: "Clean" }),
    ];
    first.tasks[0].points = 99;
    first.tasks[0].title = "Scrub grout";

    assert.equal(original[0].points, 10);
    assert.equal(original[0].title, "Clean");
    assert.equal(first.tasks[0].roomKey, "bath-b");
  });
});

describe("copied area metadata", () => {
  it("keeps the original ready-made picklist key even after the copy is renamed", () => {
    assert.equal(suggestionForKey("kitchen")?.name, "Kitchen");
    assert.equal(suggestionForKey("not-a-real-key"), undefined);
    assert.equal(suggestionForKey(null), undefined);
  });

  it("only accepts in-app return destinations", () => {
    assert.equal(safeReturnTo("/app/areas/abc?view=all"), "/app/areas/abc?view=all");
    assert.equal(safeReturnTo("https://evil.example"), "/app");
    assert.equal(safeReturnTo("//evil.example"), "/app");
    assert.equal(
      withQuery("/app/tasks/abc/edit", { returnTo: "/app", area: null }),
      "/app/tasks/abc/edit?returnTo=%2Fapp",
    );
  });
});
