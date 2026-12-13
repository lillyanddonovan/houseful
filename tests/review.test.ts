import { describe, it } from "node:test";
import assert from "node:assert/strict";
import type { Household } from "@/lib/types";
import { nextReviewDate, routineReviewDue } from "@/lib/utils";

const REFERENCE = new Date(2026, 4, 11, 12, 0, 0, 0); // Mon 11 May 2026
const daysAgo = (days: number) => {
  const date = new Date(REFERENCE);
  date.setDate(date.getDate() - days);
  return date.toISOString();
};
const dateAt = (offset: number) => {
  const date = new Date(REFERENCE);
  date.setDate(date.getDate() + offset);
  return date;
};
const key = (date: Date) => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
};

function household(overrides: Partial<Household> = {}): Household {
  return {
    id: "house",
    name: "House",
    owner_id: "owner",
    invite_code: "code",
    task_create_policy: "everyone",
    task_edit_policy: "everyone",
    task_complete_policy: "everyone",
    setup_completed_at: daysAgo(7),
    last_reviewed_at: null,
    show_kids_corner: false,
    feed_frequency: "weekly",
    feed_last_summarised_at: null,
    feed_autopost: "instant",
    feed_autopost_hour: 9,
    feed_last_autopost_at: null,
    plan_minutes: 60,
    created_at: daysAgo(30),
    ...overrides,
  };
}

describe("review rhythm", () => {
  it("prompts weekly during the first month", () => {
    assert.equal(routineReviewDue(household(), REFERENCE), true);
    assert.equal(
      routineReviewDue(household({ setup_completed_at: daysAgo(6) }), REFERENCE),
      false,
    );
  });

  it("waits a week after a review", () => {
    assert.equal(
      routineReviewDue(
        household({ setup_completed_at: daysAgo(20), last_reviewed_at: daysAgo(3) }),
        REFERENCE,
      ),
      false,
    );
    assert.equal(
      routineReviewDue(
        household({ setup_completed_at: daysAgo(20), last_reviewed_at: daysAgo(7) }),
        REFERENCE,
      ),
      true,
    );
  });

  it("settles into the longer rhythm after the first month", () => {
    assert.equal(
      routineReviewDue(
        household({ setup_completed_at: daysAgo(40), last_reviewed_at: daysAgo(10) }),
        REFERENCE,
      ),
      false,
    );
    assert.equal(
      routineReviewDue(
        household({ setup_completed_at: daysAgo(90), last_reviewed_at: daysAgo(60) }),
        REFERENCE,
      ),
      true,
    );
  });

  it("shows the next weekly check within the first month", () => {
    assert.equal(
      nextReviewDate(
        household({ setup_completed_at: daysAgo(30) }),
        REFERENCE,
      ),
      key(dateAt(5)),
    );
    assert.equal(
      nextReviewDate(
        household({ setup_completed_at: daysAgo(7) }),
        REFERENCE,
      ),
      key(dateAt(0)),
    );
  });

  it("uses the longer gap when the weekly window has closed", () => {
    assert.equal(
      nextReviewDate(
        household({
          setup_completed_at: daysAgo(30),
          last_reviewed_at: daysAgo(0),
        }),
        REFERENCE,
      ),
      key(dateAt(60)),
    );
  });
});
