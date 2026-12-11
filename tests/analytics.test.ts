import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  EVENT_NAMES,
  PAGE_VIEW_EVENTS,
  type EventName,
} from "@/lib/analytics";

describe("activation analytics", () => {
  it("tracks the activation milestones", () => {
    const milestones: EventName[] = [
      "household_created",
      "household_joined",
      "quickstart_started",
      "quickstart_completed",
      "first_task_completed",
      "third_task_completed",
      "second_member_joined",
    ];

    for (const name of milestones) {
      assert.ok(EVENT_NAMES.includes(name), `${name} is missing`);
    }
  });

  it("only sends page views through the client beacon", () => {
    for (const event of PAGE_VIEW_EVENTS) {
      assert.ok(EVENT_NAMES.includes(event));
    }

    assert.deepEqual([...PAGE_VIEW_EVENTS], [
      "onboarding_viewed",
      "setup_started",
      "app_opened",
      "feed_opened",
    ]);
  });
});
