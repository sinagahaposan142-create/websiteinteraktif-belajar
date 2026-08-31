/**
 * Level calculation — pure and deterministic.
 *
 * The curve is quadratic: reaching level L requires a cumulative XP of
 * `BASE_XP_PER_LEVEL * (L - 1)^2`. Level 1 starts at 0 XP, level 2 at 100, level
 * 3 at 400, level 4 at 900, and so on — each level costs progressively more,
 * which is a common, easily-understood progression. Both directions of the
 * curve are exposed so callers can render "XP to next level" without duplicating
 * the formula.
 */
const BASE_XP_PER_LEVEL = 100;

/** Cumulative XP required to first reach a given level (level >= 1). */
export function xpForLevel(level: number): number {
  if (level <= 1) {
    return 0;
  }
  return BASE_XP_PER_LEVEL * (level - 1) * (level - 1);
}

/** The level a learner has attained for a given cumulative XP total. */
export function levelForXp(totalXp: number): number {
  if (totalXp <= 0) {
    return 1;
  }
  // level = 1 + floor(sqrt(totalXp / BASE)). Derived by inverting xpForLevel.
  const level = 1 + Math.floor(Math.sqrt(totalXp / BASE_XP_PER_LEVEL));
  return level;
}

export interface LevelProgress {
  readonly level: number;
  readonly currentLevelXp: number;
  readonly nextLevelXp: number;
  readonly xpIntoLevel: number;
  readonly xpToNextLevel: number;
}

/** Full progress breakdown for a cumulative XP total. */
export function levelProgress(totalXp: number): LevelProgress {
  const safeXp = Math.max(0, totalXp);
  const level = levelForXp(safeXp);
  const currentLevelXp = xpForLevel(level);
  const nextLevelXp = xpForLevel(level + 1);
  return {
    currentLevelXp,
    level,
    nextLevelXp,
    xpIntoLevel: safeXp - currentLevelXp,
    xpToNextLevel: nextLevelXp - safeXp,
  };
}
