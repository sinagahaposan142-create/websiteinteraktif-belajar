/**
 * The core engine driver: turns an incoming event into a pure, side-effect-free
 * {@link GamificationEffects} description. It performs NO IO and NO idempotency
 * bookkeeping — the application/service layer loads {@link PlayerState}, decides
 * whether the event was already processed (duplicate prevention via the ledger),
 * and persists these effects transactionally.
 */
import { levelForXp } from "./level";
import { getRewardHandler } from "./registry";
import { evaluateStreak } from "./streak";
import type {
  AchievementProgressEffect,
  GamificationEffects,
  ProcessEventInput,
  UnlockedBadge,
} from "./types";

function evaluateBadges(
  input: ProcessEventInput,
  totalXpAfter: number,
  currentStreak: number,
): UnlockedBadge[] {
  const alreadyUnlocked = new Set(input.state.unlockedBadgeIds);
  const unlocked: UnlockedBadge[] = [];

  for (const badge of input.badges) {
    if (alreadyUnlocked.has(badge.id)) {
      continue;
    }
    const meetsXp = badge.requiredXp !== undefined && totalXpAfter >= badge.requiredXp;
    const meetsStreak = badge.requiredStreak !== undefined && currentStreak >= badge.requiredStreak;
    const meetsEvent =
      badge.requiredEventType !== undefined && badge.requiredEventType === input.event.type;
    if (meetsXp || meetsStreak || meetsEvent) {
      unlocked.push({ badgeId: badge.id });
    }
  }

  return unlocked;
}

function evaluateAchievements(input: ProcessEventInput): AchievementProgressEffect[] {
  const effects: AchievementProgressEffect[] = [];

  for (const achievement of input.achievements) {
    if (achievement.eventType !== input.event.type) {
      continue;
    }
    if (input.state.unlockedAchievementIds.includes(achievement.id)) {
      continue;
    }
    const prior = input.state.achievementProgress[achievement.id] ?? 0;
    const progress = Math.min(achievement.target, prior + 1);
    effects.push({
      achievementId: achievement.id,
      progress,
      target: achievement.target,
      unlocked: progress >= achievement.target,
    });
  }

  return effects;
}

export function processEvent(input: ProcessEventInput): GamificationEffects {
  const { event, rules, state } = input;
  const rule = rules[event.type];
  const handler = getRewardHandler(event.type);
  const outcome = rule.enabled ? handler.award(event, rule) : { coins: 0, xp: 0 };

  const xpAwarded = Math.max(0, Math.round(outcome.xp));
  const coinsAwarded = Math.max(0, Math.round(outcome.coins));
  const totalXpAfter = state.totalXp + xpAwarded;

  const levelBefore = levelForXp(state.totalXp);
  const levelAfter = levelForXp(totalXpAfter);

  const streak = evaluateStreak(
    event.occurredAt,
    state.currentStreak,
    state.longestStreak,
    state.lastActivityDay,
  );
  const effectiveStreak = streak ? streak.currentStreak : state.currentStreak;

  return {
    achievementProgress: evaluateAchievements(input),
    coinsAwarded,
    eventType: event.type,
    leveledUp: levelAfter > levelBefore,
    levelAfter,
    levelBefore,
    streak,
    totalXpAfter,
    unlockedBadges: evaluateBadges(input, totalXpAfter, effectiveStreak),
    xpAwarded,
  };
}
