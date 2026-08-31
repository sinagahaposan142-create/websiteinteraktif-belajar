/**
 * Pure domain types for the gamification engine.
 *
 * The engine is framework-agnostic: no Prisma, no Next, no IO. It consumes plain
 * typed structures (the current player state, the configured rules, and an
 * incoming event) and returns a described set of {@link GamificationEffects}.
 * The application/service layer is responsible for loading state, persisting the
 * effects transactionally, and enforcing idempotency.
 */

/** The built-in event set. Extensible: new events register a rule handler. */
export const GAMIFICATION_EVENT_TYPES = [
  "ASSIGNMENT_COMPLETED",
  "DAILY_LOGIN",
  "LESSON_COMPLETED",
  "PERFECT_SCORE",
  "QUIZ_COMPLETED",
] as const;

export type GamificationEventType = (typeof GAMIFICATION_EVENT_TYPES)[number];

/** A single incoming event describing something the learner did. */
export interface GamificationEvent {
  /** The learner this event belongs to. */
  readonly userId: string;
  readonly type: GamificationEventType;
  /**
   * Stable identifier of the underlying occurrence (e.g. quiz attempt id,
   * submission id, lesson id, or a day-stamp for DAILY_LOGIN). Combined with
   * userId + type it forms the idempotency key that prevents duplicate rewards.
   */
  readonly sourceId: string;
  /** Epoch milliseconds when the event occurred (server clock). */
  readonly occurredAt: number;
  /** Optional numeric signal a rule may read (e.g. score percent 0..100). */
  readonly value?: number;
}

/** Per-event XP/coin rule, adjustable by an admin and read by the engine. */
export interface XpRule {
  readonly eventType: GamificationEventType;
  readonly xp: number;
  readonly coins: number;
  readonly enabled: boolean;
}

export type XpRuleSet = Readonly<Record<GamificationEventType, XpRule>>;

/** Immutable snapshot of a learner's gamification state before an event. */
export interface PlayerState {
  readonly totalXp: number;
  readonly coins: number;
  /** Consecutive-day streak length. */
  readonly currentStreak: number;
  readonly longestStreak: number;
  /**
   * Local calendar day (YYYY-MM-DD) of the learner's last counted activity, or
   * null if they have never been active. Used for streak continuity.
   */
  readonly lastActivityDay: string | null;
  /** Ids of badges already unlocked (for duplicate-unlock guarding). */
  readonly unlockedBadgeIds: readonly string[];
  /** Achievement progress keyed by achievementId. */
  readonly achievementProgress: Readonly<Record<string, number>>;
  /** Ids of achievements already unlocked. */
  readonly unlockedAchievementIds: readonly string[];
}

/** A badge definition (catalog). Unlocked when its condition is satisfied. */
export interface BadgeDefinition {
  readonly id: string;
  readonly name: string;
  /** Cumulative-XP threshold that unlocks the badge, if XP-based. */
  readonly requiredXp?: number;
  /** Streak length that unlocks the badge, if streak-based. */
  readonly requiredStreak?: number;
  /** Event type whose first occurrence unlocks the badge, if event-based. */
  readonly requiredEventType?: GamificationEventType;
}

/** An achievement definition (catalog): progress accrues toward a target. */
export interface AchievementDefinition {
  readonly id: string;
  readonly name: string;
  /** Event type whose occurrences advance this achievement. */
  readonly eventType: GamificationEventType;
  /** Occurrences required to unlock. */
  readonly target: number;
}

/** A badge unlocked as a result of processing an event. */
export interface UnlockedBadge {
  readonly badgeId: string;
}

/** Achievement progress produced by processing an event. */
export interface AchievementProgressEffect {
  readonly achievementId: string;
  readonly progress: number;
  readonly target: number;
  readonly unlocked: boolean;
}

/** Streak transition produced by processing an event. */
export interface StreakEffect {
  readonly currentStreak: number;
  readonly longestStreak: number;
  readonly lastActivityDay: string;
}

/**
 * The complete, side-effect-free description of what an event should change.
 * The service persists this atomically; the engine itself performs no IO.
 */
export interface GamificationEffects {
  readonly eventType: GamificationEventType;
  readonly xpAwarded: number;
  readonly coinsAwarded: number;
  readonly totalXpAfter: number;
  readonly levelBefore: number;
  readonly levelAfter: number;
  readonly leveledUp: boolean;
  readonly streak: StreakEffect | null;
  readonly unlockedBadges: readonly UnlockedBadge[];
  readonly achievementProgress: readonly AchievementProgressEffect[];
}

/** Inputs required to process an event. */
export interface ProcessEventInput {
  readonly event: GamificationEvent;
  readonly state: PlayerState;
  readonly rules: XpRuleSet;
  readonly badges: readonly BadgeDefinition[];
  readonly achievements: readonly AchievementDefinition[];
}

/** A leaderboard row before ranking. */
export interface LeaderboardCandidate {
  readonly userId: string;
  readonly displayName: string;
  readonly xp: number;
}

/** A ranked leaderboard row. */
export interface LeaderboardEntry {
  readonly userId: string;
  readonly displayName: string;
  readonly xp: number;
  readonly rank: number;
}
