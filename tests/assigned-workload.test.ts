import { describe, it } from "node:test";
import assert from "node:assert/strict";
import type { HouseholdMember, Task } from "@/lib/types";
import { assignedWorkload } from "@/lib/utils";

const member = (id: string): HouseholdMember => ({
  id,
  household_id: "house",
  user_id: `user-${id}`,
  display_name: id,
  role: "adult",
  color: "#628B8D",
  emoji: "🙂",
  created_at: "2026-01-01T00:00:00.000Z",
});

function task(overrides: Partial<Task> = {}): Task {
  return {
    id: "task-1",
    household_id: "house",
    room_id: null,
    room: null,
    title: "A job",
    notes: null,
    category: "cleaning",
    status: "todo",
    priority: "medium",
    points: 20,
    duration_minutes: 30,
    frequency_interval: 1,
    frequency_unit: "week",
    frequency_weekday: null,
    frequency_monthday: null,
    due_date: null,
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

describe("assignedWorkload", () => {
  const alex = member("alex");
  const sam = member("sam");

  it("counts open cards, minutes and points per member", () => {
    const result = assignedWorkload(
      [alex, sam],
      [
        task({ id: "a1", points: 20, duration_minutes: 30, assignees: [alex] }),
        task({ id: "a2", points: 10, duration_minutes: 10, assignees: [alex, sam] }),
        task({ id: "s1", points: 15, duration_minutes: 45, assignees: [sam] }),
      ],
    );

    assert.deepEqual(
      result.map((row) => ({
        id: row.member.id,
        cards: row.cards,
        minutes: row.minutes,
        points: row.points,
        totalCards: row.totalCards,
        totalMinutes: row.totalMinutes,
        totalPoints: row.totalPoints,
      })),
      [
        {
          id: "alex",
          cards: 2,
          minutes: 35,
          points: 25,
          totalCards: 2,
          totalMinutes: 35,
          totalPoints: 25,
        },
        {
          id: "sam",
          cards: 2,
          minutes: 50,
          points: 20,
          totalCards: 2,
          totalMinutes: 50,
          totalPoints: 20,
        },
      ],
    );
  });

  it("separates open workload from all-time assigned totals", () => {
    const result = assignedWorkload(
      [alex, sam],
      [
        task({
          id: "done-alex",
          status: "done",
          points: 30,
          duration_minutes: 20,
          assignees: [alex],
        }),
        task({
          id: "done-shared",
          status: "done",
          points: 10,
          duration_minutes: 10,
          assignees: [alex, sam],
        }),
        task({
          id: "open-unassigned",
          points: 99,
          duration_minutes: 99,
          assignees: [],
        }),
        task({
          id: "still-open",
          points: 10,
          duration_minutes: 15,
          assignees: [alex],
        }),
      ],
    );
    assert.deepEqual(
      {
        cards: result[0].cards,
        minutes: result[0].minutes,
        points: result[0].points,
        totalCards: result[0].totalCards,
        totalMinutes: result[0].totalMinutes,
        totalPoints: result[0].totalPoints,
      },
      {
        cards: 1,
        minutes: 15,
        points: 10,
        totalCards: 3,
        totalMinutes: 40,
        totalPoints: 45,
      },
    );
    assert.equal(result[1].cards, 0);
    assert.equal(result[1].totalCards, 1);
    assert.equal(result[1].totalMinutes, 5);
    assert.equal(result[1].totalPoints, 5);
  });

  it("uses the effective duration fallback for cards without minutes", () => {
    const result = assignedWorkload(
      [alex],
      [task({ points: 10, duration_minutes: null, assignees: [alex] })],
    );
    assert.equal(result[0].minutes, 15);
  });
});
