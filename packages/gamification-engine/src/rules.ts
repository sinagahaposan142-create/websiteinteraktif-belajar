/**
 * Default XP rule set. These are the seed values an admin can later override in
 * persisted configuration; the engine always reads the rules passed to it, so
 * changing an admin rule changes the award without any code change.
 */
import {
  GAMIFICATION_EVENT_TYPES,
  type GamificationEventType,
  type XpRule,
  type XpRuleSet,
} from "./types";

const DEFAULTS: Readonly<Record<GamificationEventType, { xp: number; coins: number }>> = {
  ASSIGNMENT_COMPLETED: { coins: 15, xp: 75 },
  DAILY_LOGIN: { coins: 5, xp: 20 },
  LESSON_COMPLETED: { coins: 10, xp: 50 },
  PERFECT_SCORE: { coins: 40, xp: 150 },
  QUIZ_COMPLETED: { coins: 20, xp: 100 },
};

/** Builds the default rule set (all events enabled). */
export function defaultRuleSet(): XpRuleSet {
  const entries = GAMIFICATION_EVENT_TYPES.map((eventType): [GamificationEventType, XpRule] => [
    eventType,
    { coins: DEFAULTS[eventType].coins, enabled: true, eventType, xp: DEFAULTS[eventType].xp },
  ]);
  return Object.fromEntries(entries) as XpRuleSet;
}

/** Merges persisted overrides onto the defaults, yielding a complete rule set. */
export function buildRuleSet(overrides: readonly XpRule[]): XpRuleSet {
  const base = defaultRuleSet();
  const merged: Record<GamificationEventType, XpRule> = { ...base };
  for (const override of overrides) {
    merged[override.eventType] = override;
  }
  return merged;
}
