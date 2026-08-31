import { describe, expect, it } from "vitest";

import { levelForXp, levelProgress, xpForLevel } from "./level";

describe("level calculation", () => {
  it("maps cumulative XP thresholds to levels", () => {
    expect(xpForLevel(1)).toBe(0);
    expect(xpForLevel(2)).toBe(100);
    expect(xpForLevel(3)).toBe(400);
    expect(xpForLevel(4)).toBe(900);
  });

  it("returns level 1 for zero or negative XP", () => {
    expect(levelForXp(0)).toBe(1);
    expect(levelForXp(-50)).toBe(1);
  });

  it("computes the attained level at and around boundaries", () => {
    expect(levelForXp(99)).toBe(1);
    expect(levelForXp(100)).toBe(2);
    expect(levelForXp(399)).toBe(2);
    expect(levelForXp(400)).toBe(3);
    expect(levelForXp(899)).toBe(3);
    expect(levelForXp(900)).toBe(4);
  });

  it("reports progress into the current level and remaining XP", () => {
    const progress = levelProgress(150);
    expect(progress.level).toBe(2);
    expect(progress.currentLevelXp).toBe(100);
    expect(progress.nextLevelXp).toBe(400);
    expect(progress.xpIntoLevel).toBe(50);
    expect(progress.xpToNextLevel).toBe(250);
  });

  it("is the inverse of xpForLevel at every level boundary", () => {
    for (let level = 1; level <= 20; level += 1) {
      expect(levelForXp(xpForLevel(level))).toBe(level);
    }
  });
});
