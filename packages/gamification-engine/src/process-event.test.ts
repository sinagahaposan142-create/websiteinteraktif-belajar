import { describe, expect, it } from "vitest";

import { processEvent } from "./process-event";
import { getRewardHandler, registerRewardHandler } from "./registry";
import { defaultRuleSet } from "./rules";
import type {
  AchievementDefinition,
  BadgeDefinition,
  GamificationEvent,
  PlayerState,
  ProcessEventInput,
} from "./types";

const day0 = Date.parse("2026-03-01T09:00:00.000Z");

function baseState(overrides: Partial<PlayerState> = {}): PlayerState {
  return {
    achievementProgress: {},
    coins: 0,
    currentStreak: 0,
    lastActivityDay: null,
    longestStreak: 0,
    totalXp: 0,
    unlockedAchievementIds: [],
    unlockedBadgeIds: [],
    ...overrides,
  };
}

function baseEvent(overrides: Partial<GamificationEvent> = {}): GamificationEvent {
  return {
    occurredAt: day0,
    sourceId: "attempt-1",
    type: "QUIZ_COMPLETED",
    userId: "u-1",
    ...overrides,
  };
}

function buildInput(overrides: Partial<ProcessEventInput> = {}): ProcessEventInput {
  return {
    achievements: [],
    badges: [],
    event: baseEvent(),
    rules: defaultRuleSet(),
    state: baseState(),
    ...overrides,
  };
}

describe("processEvent — XP awards", () => {
  it("awards the configured XP and coins for an event", () => {
    const effects = processEvent(buildInput());
    expect(effects.xpAwarded).toBe(100);
    expect(effects.coinsAwarded).toBe(20);
    expect(effects.totalXpAfter).toBe(100);
  });

  it("awards nothing when the rule for the event type is disabled", () => {
    const rules = { ...defaultRuleSet() };
    rules.QUIZ_COMPLETED = { ...rules.QUIZ_COMPLETED, enabled: false };
    const effects = processEvent(buildInput({ rules }));
    expect(effects.xpAwarded).toBe(0);
    expect(effects.coinsAwarded).toBe(0);
    expect(effects.totalXpAfter).toBe(0);
  });

  it("adds XP onto the existing total", () => {
    const effects = processEvent(buildInput({ state: baseState({ totalXp: 350 }) }));
    expect(effects.totalXpAfter).toBe(450);
  });
});

describe("processEvent — level up", () => {
  it("reports a level up when the award crosses a threshold", () => {
    // 350 XP is level 2; +100 (QUIZ_COMPLETED) = 450 XP is level 3.
    const effects = processEvent(buildInput({ state: baseState({ totalXp: 350 }) }));
    expect(effects.levelBefore).toBe(2);
    expect(effects.levelAfter).toBe(3);
    expect(effects.leveledUp).toBe(true);
  });

  it("does not report a level up within the same level", () => {
    const effects = processEvent(buildInput({ state: baseState({ totalXp: 100 }) }));
    expect(effects.leveledUp).toBe(false);
  });
});

describe("processEvent — badges", () => {
  const xpBadge: BadgeDefinition = { id: "b-xp", name: "Century", requiredXp: 100 };
  const eventBadge: BadgeDefinition = {
    id: "b-first-quiz",
    name: "First Quiz",
    requiredEventType: "QUIZ_COMPLETED",
  };

  it("unlocks an XP badge when the threshold is reached", () => {
    const effects = processEvent(buildInput({ badges: [xpBadge] }));
    expect(effects.unlockedBadges).toEqual([{ badgeId: "b-xp" }]);
  });

  it("does not unlock an XP badge below the threshold", () => {
    const rules = { ...defaultRuleSet() };
    rules.QUIZ_COMPLETED = { ...rules.QUIZ_COMPLETED, xp: 40 };
    const effects = processEvent(buildInput({ badges: [xpBadge], rules }));
    expect(effects.unlockedBadges).toEqual([]);
  });

  it("does not re-unlock a badge already held", () => {
    const effects = processEvent(
      buildInput({
        badges: [xpBadge],
        state: baseState({ totalXp: 500, unlockedBadgeIds: ["b-xp"] }),
      }),
    );
    expect(effects.unlockedBadges).toEqual([]);
  });

  it("unlocks an event badge on the matching event", () => {
    const effects = processEvent(buildInput({ badges: [eventBadge] }));
    expect(effects.unlockedBadges).toEqual([{ badgeId: "b-first-quiz" }]);
  });
});

describe("processEvent — achievements", () => {
  const achievement: AchievementDefinition = {
    eventType: "QUIZ_COMPLETED",
    id: "a-10-quiz",
    name: "Quiz Master",
    target: 3,
  };

  it("advances progress by one for a matching event", () => {
    const effects = processEvent(
      buildInput({
        achievements: [achievement],
        state: baseState({ achievementProgress: { "a-10-quiz": 1 } }),
      }),
    );
    expect(effects.achievementProgress).toEqual([
      { achievementId: "a-10-quiz", progress: 2, target: 3, unlocked: false },
    ]);
  });

  it("marks unlocked when progress reaches the target", () => {
    const effects = processEvent(
      buildInput({
        achievements: [achievement],
        state: baseState({ achievementProgress: { "a-10-quiz": 2 } }),
      }),
    );
    expect(effects.achievementProgress[0]?.unlocked).toBe(true);
  });

  it("ignores achievements for other event types", () => {
    const effects = processEvent(
      buildInput({ achievements: [{ ...achievement, eventType: "LESSON_COMPLETED" }] }),
    );
    expect(effects.achievementProgress).toEqual([]);
  });
});

describe("processEvent — streak", () => {
  it("starts a streak on first activity", () => {
    const effects = processEvent(buildInput());
    expect(effects.streak?.currentStreak).toBe(1);
  });

  it("returns no streak change for same-day activity", () => {
    const effects = processEvent(
      buildInput({ state: baseState({ currentStreak: 1, lastActivityDay: "2026-03-01" }) }),
    );
    expect(effects.streak).toBeNull();
  });
});

describe("processEvent — extensibility", () => {
  it("dispatches through the registry, so replacing a handler changes scoring with no driver change", () => {
    // The driver never switches on the type inline: it resolves the handler from
    // the registry. Registering a custom handler for an event type therefore
    // changes how that type scores without any edit to processEvent. Here we
    // swap QUIZ_COMPLETED for a handler that scales by the event value, then
    // restore the built-in flat handler so other tests are unaffected.
    const flatQuizHandler = getRewardHandler("QUIZ_COMPLETED");
    try {
      registerRewardHandler({
        award: (event) => ({ coins: 0, xp: Math.round((event.value ?? 0) * 2) }),
        type: "QUIZ_COMPLETED",
      });
      const effects = processEvent(buildInput({ event: baseEvent({ value: 30 }) }));
      expect(effects.xpAwarded).toBe(60);
    } finally {
      registerRewardHandler(flatQuizHandler);
    }
  });
});
