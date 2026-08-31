import type { GamificationEventType } from "@belajargratis/database";
import {
  buildLeaderboard,
  buildRuleSet,
  type Clock,
  type GamificationEvent,
  levelProgress,
  processEvent,
  SystemClock,
} from "@belajargratis/gamification-engine";
import type { AuthenticatedUser } from "@belajargratis/shared-types";
import { AppError } from "@belajargratis/utils";
import type {
  LeaderboardQueryInput,
  ToggleClassLeaderboardInput,
  UpdateXpRuleInput,
} from "@belajargratis/validation";

import type { RequestContext } from "../auth/request-context";
import { notify } from "../notification";
import * as repository from "./gamification.repository";

export interface ProfileDto {
  readonly coins: number;
  readonly currentStreak: number;
  readonly level: number;
  readonly longestStreak: number;
  readonly totalXp: number;
  readonly userId: string;
  readonly xpIntoLevel: number;
  readonly xpToNextLevel: number;
}

export interface LedgerEntryDto {
  readonly coinDelta: number;
  readonly createdAt: string;
  readonly eventType: string;
  readonly id: string;
  readonly sourceId: string;
  readonly xpDelta: number;
}

export interface LeaderboardEntryDto {
  readonly displayName: string;
  readonly rank: number;
  readonly userId: string;
  readonly xp: number;
}

export interface RecordEventResult {
  readonly duplicate: boolean;
  readonly level: number;
  readonly totalXp: number;
  readonly xpAwarded: number;
}

export interface XpRuleDto {
  readonly coins: number;
  readonly enabled: boolean;
  readonly eventType: string;
  readonly xp: number;
}

function forbidden(message: string): AppError {
  return new AppError(message, { code: "FORBIDDEN", expose: true, statusCode: 403 });
}

function notFound(message: string): AppError {
  return new AppError(message, { code: "NOT_FOUND", expose: true, statusCode: 404 });
}

const DAY_MS = 86_400_000;

/**
 * Internal entrypoint that other domains call when a learner does something
 * rewardable (quiz/assignment/lesson completion, daily login, perfect score).
 * Loads the learner's state + current admin rules, runs the PURE engine, and
 * persists the effects idempotently. A duplicate (same userId+eventType+
 * sourceId) is a no-op — the ledger's unique constraint guarantees a single
 * reward per occurrence. Scoring/XP is NEVER computed on the client.
 */
export async function recordGamificationEvent(
  userId: string,
  eventType: GamificationEventType,
  sourceId: string,
  options: { readonly occurredAt?: number; readonly value?: number; readonly clock?: Clock } = {},
): Promise<RecordEventResult> {
  const clock = options.clock ?? new SystemClock();
  const [state, ruleOverrides, badges, achievements] = await Promise.all([
    repository.loadPlayerState(userId),
    repository.listXpRules(),
    repository.listBadgeDefinitions(),
    repository.listAchievementDefinitions(),
  ]);

  const rules = buildRuleSet(ruleOverrides);
  const event: GamificationEvent = {
    occurredAt: options.occurredAt ?? clock.now(),
    sourceId,
    type: eventType,
    userId,
    ...(options.value !== undefined ? { value: options.value } : {}),
  };

  const effects = processEvent({ achievements, badges, event, rules, state });
  const outcome = await repository.applyEffects({ effects, eventType, sourceId, userId });

  if (outcome.duplicate) {
    return { duplicate: true, level: effects.levelBefore, totalXp: state.totalXp, xpAwarded: 0 };
  }

  // Integration: a newly-unlocked badge/achievement produces a notification.
  // Best-effort + idempotent (dedupe key), so it never breaks reward recording.
  await emitUnlockNotifications(userId, effects);

  return {
    duplicate: false,
    level: outcome.level,
    totalXp: outcome.totalXp,
    xpAwarded: effects.xpAwarded,
  };
}

async function emitUnlockNotifications(
  userId: string,
  effects: { readonly unlockedBadges: readonly { badgeId: string }[]; readonly achievementProgress: readonly { achievementId: string; unlocked: boolean }[] },
): Promise<void> {
  try {
    for (const badge of effects.unlockedBadges) {
      await notify({
        body: "You unlocked a new badge. Keep it up!",
        dedupeKey: `badge:${badge.badgeId}`,
        linkUrl: "/dashboard",
        title: "Achievement unlocked",
        type: "ACHIEVEMENT_UNLOCKED",
        userId,
      });
    }
    for (const achievement of effects.achievementProgress) {
      if (achievement.unlocked) {
        await notify({
          body: "You completed an achievement!",
          dedupeKey: `achievement:${achievement.achievementId}`,
          linkUrl: "/dashboard",
          title: "Achievement unlocked",
          type: "ACHIEVEMENT_UNLOCKED",
          userId,
        });
      }
    }
  } catch {
    // Notifications are a non-critical side effect of reward recording.
  }
}

/** A learner reads their own gamification profile (level/XP/coins/streak). */
export async function getMyProfile(actor: AuthenticatedUser): Promise<ProfileDto> {
  const profile = await repository.getProfile(actor.id);
  const totalXp = profile?.totalXp ?? 0;
  const progress = levelProgress(totalXp);
  return {
    coins: profile?.coins ?? 0,
    currentStreak: profile?.currentStreak ?? 0,
    level: progress.level,
    longestStreak: profile?.longestStreak ?? 0,
    totalXp,
    userId: actor.id,
    xpIntoLevel: progress.xpIntoLevel,
    xpToNextLevel: progress.xpToNextLevel,
  };
}

/** A learner reads their own XP history (the ledger). */
export async function getMyHistory(actor: AuthenticatedUser): Promise<LedgerEntryDto[]> {
  const entries = await repository.listLedger(actor.id);
  return entries.map((entry) => ({
    coinDelta: entry.coinDelta,
    createdAt: entry.createdAt.toISOString(),
    eventType: entry.eventType,
    id: entry.id,
    sourceId: entry.sourceId,
    xpDelta: entry.xpDelta,
  }));
}

function windowFor(
  period: "weekly" | "monthly" | "all-time",
  now: number,
): { since: Date; until: Date } | null {
  if (period === "all-time") {
    return null;
  }
  const until = new Date(now);
  const since = new Date(now - (period === "weekly" ? 7 : 30) * DAY_MS);
  return { since, until };
}

/**
 * Returns a ranked leaderboard for a scope (class/school) and period
 * (weekly/monthly/all-time). A class-scoped leaderboard is refused when the
 * teacher has disabled it for that class. "School" scope is represented as the
 * platform-wide board — there is no School model yet (documented limitation).
 */
export async function getLeaderboard(
  query: LeaderboardQueryInput,
  actor: AuthenticatedUser,
  options: { readonly clock?: Clock } = {},
): Promise<LeaderboardEntryDto[]> {
  const clock = options.clock ?? new SystemClock();

  let classId: string | undefined;
  if (query.scope === "class") {
    const classRecord = await repository.findClassById(query.classId as string);
    if (!classRecord) {
      throw notFound("Class not found.");
    }
    if (!classRecord.leaderboardEnabled) {
      throw forbidden("The leaderboard is disabled for this class.");
    }
    classId = classRecord.id;
  }

  const window = windowFor(query.period, clock.now());
  const rows = window
    ? await repository.leaderboardWindowed(window.since, window.until, classId)
    : await repository.leaderboardAllTime(classId);

  const ranked = buildLeaderboard(
    rows.map((row) => ({ displayName: row.displayName, userId: row.userId, xp: row.xp })),
  );
  return ranked.map((entry) => ({
    displayName: entry.displayName,
    rank: entry.rank,
    userId: entry.userId,
    xp: entry.xp,
  }));
}

/** Admin reads the effective XP rule set (defaults merged with overrides). */
export async function listRules(): Promise<XpRuleDto[]> {
  const overrides = await repository.listXpRules();
  const rules = buildRuleSet(overrides);
  return Object.values(rules).map((rule) => ({
    coins: rule.coins,
    enabled: rule.enabled,
    eventType: rule.eventType,
    xp: rule.xp,
  }));
}

/** Admin changes an XP rule for an event type. */
export async function updateRule(
  input: UpdateXpRuleInput,
  actor: AuthenticatedUser,
  context: RequestContext,
): Promise<XpRuleDto> {
  const overrides = await repository.listXpRules();
  const current = buildRuleSet(overrides)[input.eventType];
  const rule = await repository.upsertXpRule({
    coins: input.coins ?? current.coins,
    enabled: input.enabled ?? current.enabled,
    eventType: input.eventType,
    xp: input.xp ?? current.xp,
  });

  await repository.recordAuditLog({
    action: "gamification.rule.update",
    actorId: actor.id,
    ipAddress: context.ipAddress,
    targetId: input.eventType,
    targetType: "xp_rule",
    userAgent: context.userAgent,
  });

  return { coins: rule.coins, enabled: rule.enabled, eventType: rule.eventType, xp: rule.xp };
}

/** Teacher enables/disables the leaderboard for a class they own. */
export async function setClassLeaderboard(
  classId: string,
  input: ToggleClassLeaderboardInput,
  actor: AuthenticatedUser,
  context: RequestContext,
): Promise<{ readonly classId: string; readonly leaderboardEnabled: boolean }> {
  const classRecord = await repository.findClassById(classId);
  if (!classRecord) {
    throw notFound("Class not found.");
  }
  if (classRecord.teacherId !== actor.id) {
    throw forbidden("You do not manage this class.");
  }

  await repository.setClassLeaderboardEnabled(classId, input.enabled);

  await repository.recordAuditLog({
    action: "gamification.leaderboard.toggle",
    actorId: actor.id,
    ipAddress: context.ipAddress,
    targetId: classId,
    targetType: "class",
    userAgent: context.userAgent,
  });

  return { classId, leaderboardEnabled: input.enabled };
}
