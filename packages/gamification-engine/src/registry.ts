/**
 * Event-type registry (strategy pattern), mirroring the quiz engine.
 *
 * Each {@link GamificationEventType} maps to a {@link RewardHandler} that decides
 * the XP/coin award for an occurrence, given the configured rule and the event.
 * The {@link processEvent} driver dispatches purely through this registry and
 * never switches on the event type inline, so adding a NEW event type requires
 * only implementing a handler and registering it — no edit to the driver.
 */
import { GamificationEngineError } from "./errors";
import type { GamificationEvent, GamificationEventType, XpRule } from "./types";

export interface RewardOutcome {
  readonly xp: number;
  readonly coins: number;
}

export interface RewardHandler {
  readonly type: GamificationEventType;
  /**
   * Computes the award for one occurrence. `rule` is the admin-configured base
   * award for this event type; a handler may scale it (e.g. by `event.value`).
   * Returning zero XP/coins is valid (e.g. a disabled rule).
   */
  award(event: GamificationEvent, rule: XpRule): RewardOutcome;
}

const registry = new Map<GamificationEventType, RewardHandler>();

export function registerRewardHandler(handler: RewardHandler): void {
  registry.set(handler.type, handler);
}

export function getRewardHandler(type: GamificationEventType): RewardHandler {
  const handler = registry.get(type);
  if (handler === undefined) {
    throw new GamificationEngineError(
      "UNKNOWN_EVENT_TYPE",
      `No reward handler registered for event type: ${type}.`,
    );
  }
  return handler;
}

export function hasRewardHandler(type: GamificationEventType): boolean {
  return registry.has(type);
}

/** A flat award: grant the rule's configured XP/coins when enabled. */
function flatAward(type: GamificationEventType): RewardHandler {
  return {
    award: (_event, rule) =>
      rule.enabled ? { coins: rule.coins, xp: rule.xp } : { coins: 0, xp: 0 },
    type,
  };
}

// Seed the registry with the built-in event handlers. Most events grant their
// configured flat award; the set is open for extension via registerRewardHandler.
registerRewardHandler(flatAward("ASSIGNMENT_COMPLETED"));
registerRewardHandler(flatAward("DAILY_LOGIN"));
registerRewardHandler(flatAward("LESSON_COMPLETED"));
registerRewardHandler(flatAward("PERFECT_SCORE"));
registerRewardHandler(flatAward("QUIZ_COMPLETED"));
