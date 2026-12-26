import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  completionTimestampError,
  completionTimestampForKey,
} from "@/lib/completion-date";
import { toDateKey } from "@/lib/utils";

const REF = new Date(2026, 4, 15, 14, 30, 0, 0); // Fri 2026-05-15 14:30 local

describe("back-dated completion timestamps", () => {
  it("keeps the chosen local day while preserving the current time of day", () => {
    const iso = completionTimestampForKey("2026-05-13", REF);
    const parsed = new Date(iso);
    assert.equal(toDateKey(parsed), "2026-05-13");
    assert.equal(parsed.getHours(), 14);
    assert.equal(parsed.getMinutes(), 30);
  });

  it("uses the current moment when today is chosen", () => {
    assert.equal(completionTimestampForKey("2026-05-15", REF), REF.toISOString());
  });

  it("accepts past or today timestamps and rejects future ones", () => {
    assert.equal(
      completionTimestampError(completionTimestampForKey("2026-05-14", REF), REF),
      null,
    );
    assert.equal(completionTimestampError(REF.toISOString(), REF), null);
    assert.match(
      completionTimestampError(
        new Date(REF.getTime() + 60 * 60 * 1000).toISOString(),
        REF,
      ) ?? "",
      /today or earlier/,
    );
  });

  it("rejects unreadable dates", () => {
    assert.equal(completionTimestampError("not-a-date", REF), "Choose a valid completion day.");
    assert.equal(completionTimestampError(undefined, REF), null);
  });
});
