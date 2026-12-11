import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  cleanNotes,
  composeTaskNotes,
  shareToFeed,
} from "@/lib/utils";

describe("task feed sharing", () => {
  it("shares by default and keeps the marker out of the notes", () => {
    const notes = composeTaskNotes("Wipe the benches", {
      shareToFeed: true,
    });

    assert.equal(notes, "Wipe the benches");
    assert.equal(shareToFeed(notes), true);
    assert.equal(cleanNotes(notes), "Wipe the benches");
  });

  it("round-trips an opt-out without leaking the marker", () => {
    const notes = composeTaskNotes("Private paperwork", {
      shareToFeed: false,
    });

    assert.match(notes ?? "", /\[\[feed:off\]\]/);
    assert.equal(shareToFeed(notes), false);
    assert.equal(cleanNotes(notes), "Private paperwork");
  });

  it("keeps the other task markers intact", () => {
    const notes = composeTaskNotes("Clean the gutters", {
      seasonMonths: [4, 10],
      snoozedUntil: "2026-12-20",
      shareToFeed: false,
    });

    assert.match(notes ?? "", /\[\[season:4,10\]\]/);
    assert.match(notes ?? "", /\[\[snooze:2026-12-20\]\]/);
    assert.equal(shareToFeed(notes), false);
    assert.equal(cleanNotes(notes), "Clean the gutters");
  });

  it("treats an empty note as shared", () => {
    assert.equal(shareToFeed(null), true);
    assert.equal(shareToFeed(""), true);
  });
});
