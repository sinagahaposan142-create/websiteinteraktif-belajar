/**
 * Streak evaluation — pure and deterministic.
 *
 * A streak counts consecutive calendar days on which the learner had counted
 * activity. The "day" is derived from an epoch-millis timestamp in UTC so the
 * result is stable and testable. Activity on the same day is a no-op; activity
 * on the immediately following day increments the streak; a gap of two or more
 * days resets the streak to 1.
 */
import type { StreakEffect } from "./types";

const MS_PER_DAY = 86_400_000;

/** Converts epoch millis to a UTC calendar day string (YYYY-MM-DD). */
export function toDayKey(epochMs: number): string {
  return new Date(epochMs).toISOString().slice(0, 10);
}

function dayNumber(dayKey: string): number {
  return Math.floor(Date.parse(`${dayKey}T00:00:00.000Z`) / MS_PER_DAY);
}

/**
 * Computes the streak transition for activity occurring at `occurredAt`, given
 * the learner's prior streak state. Returns null when the activity falls on the
 * same day as the last counted activity (no streak change).
 */
export function evaluateStreak(
  occurredAt: number,
  currentStreak: number,
  longestStreak: number,
  lastActivityDay: string | null,
): StreakEffect | null {
  const today = toDayKey(occurredAt);

  if (lastActivityDay === today) {
    return null;
  }

  let nextStreak: number;
  if (lastActivityDay === null) {
    nextStreak = 1;
  } else {
    const gap = dayNumber(today) - dayNumber(lastActivityDay);
    nextStreak = gap === 1 ? currentStreak + 1 : 1;
  }

  return {
    currentStreak: nextStreak,
    lastActivityDay: today,
    longestStreak: Math.max(longestStreak, nextStreak),
  };
}
