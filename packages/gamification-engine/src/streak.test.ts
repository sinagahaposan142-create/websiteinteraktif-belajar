import { describe, expect, it } from "vitest";

import { evaluateStreak, toDayKey } from "./streak";

const DAY = 86_400_000;
const day0 = Date.parse("2026-03-01T08:00:00.000Z");

describe("streak evaluation", () => {
  it("starts a streak at 1 for the first activity", () => {
    const effect = evaluateStreak(day0, 0, 0, null);
    expect(effect).toEqual({
      currentStreak: 1,
      lastActivityDay: "2026-03-01",
      longestStreak: 1,
    });
  });

  it("returns null for same-day activity (no change)", () => {
    expect(evaluateStreak(day0 + 3_600_000, 1, 1, "2026-03-01")).toBeNull();
  });

  it("increments on the immediately following day", () => {
    const effect = evaluateStreak(day0 + DAY, 1, 1, "2026-03-01");
    expect(effect?.currentStreak).toBe(2);
    expect(effect?.longestStreak).toBe(2);
    expect(effect?.lastActivityDay).toBe("2026-03-02");
  });

  it("resets to 1 after a gap of two or more days", () => {
    const effect = evaluateStreak(day0 + 3 * DAY, 5, 5, "2026-03-01");
    expect(effect?.currentStreak).toBe(1);
    // longest streak is preserved across a reset.
    expect(effect?.longestStreak).toBe(5);
  });

  it("derives a stable UTC day key", () => {
    expect(toDayKey(day0)).toBe("2026-03-01");
  });
});
