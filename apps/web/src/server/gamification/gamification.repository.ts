import { getDatabase, Prisma } from "@belajargratis/database";
import type { GamificationEventType } from "@belajargratis/database";
import type {
  AchievementDefinition,
  BadgeDefinition,
  GamificationEffects,
  PlayerState,
  XpRule,
} from "@belajargratis/gamification-engine";

/**
 * Persistence layer for the gamification domain. All Prisma access flows through
 * here with narrow select. The append + aggregate-update + badge/achievement
 * writes run inside a single transaction, and the XP ledger's
 * unique(userId,eventType,sourceId) constraint is what makes reward granting
 * idempotent — a duplicate event is caught here and reported to the service.
 */

export { recordAuditLog } from "../auth/auth.repository";
export { findClassById } from "../class/class.repository";

export interface ProfileRecord {
  readonly achievementProgress: Readonly<Record<string, number>>;
  readonly coins: number;
  readonly currentStreak: number;
  readonly lastActivityDay: string | null;
  readonly level: number;
  readonly longestStreak: number;
  readonly totalXp: number;
  readonly unlockedAchievementIds: readonly string[];
  readonly unlockedBadgeIds: readonly string[];
  readonly userId: string;
}

export interface LedgerRecord {
  readonly coinDelta: number;
  readonly createdAt: Date;
  readonly eventType: GamificationEventType;
  readonly id: string;
  readonly sourceId: string;
  readonly xpDelta: number;
}

const EMPTY_STATE: PlayerState = {
  achievementProgress: {},
  coins: 0,
  currentStreak: 0,
  lastActivityDay: null,
  longestStreak: 0,
  totalXp: 0,
  unlockedAchievementIds: [],
  unlockedBadgeIds: [],
};

/** Loads a learner's full engine-facing state (profile + badges + achievements). */
export async function loadPlayerState(userId: string): Promise<PlayerState> {
  const database = getDatabase();
  const [profile, userBadges, userAchievements] = await Promise.all([
    database.gamificationProfile.findUnique({
      select: {
        coins: true,
        currentStreak: true,
        lastActivityDay: true,
        longestStreak: true,
        totalXp: true,
      },
      where: { userId },
    }),
    database.userBadge.findMany({ select: { badgeId: true }, where: { userId } }),
    database.userAchievement.findMany({
      select: { achievementId: true, progress: true, unlockedAt: true },
      where: { userId },
    }),
  ]);

  if (!profile) {
    return EMPTY_STATE;
  }

  const achievementProgress: Record<string, number> = {};
  const unlockedAchievementIds: string[] = [];
  for (const entry of userAchievements) {
    achievementProgress[entry.achievementId] = entry.progress;
    if (entry.unlockedAt !== null) {
      unlockedAchievementIds.push(entry.achievementId);
    }
  }

  return {
    achievementProgress,
    coins: profile.coins,
    currentStreak: profile.currentStreak,
    lastActivityDay: profile.lastActivityDay,
    longestStreak: profile.longestStreak,
    totalXp: profile.totalXp,
    unlockedAchievementIds,
    unlockedBadgeIds: userBadges.map((badge) => badge.badgeId),
  };
}

export async function getProfile(userId: string): Promise<ProfileRecord | null> {
  const state = await loadPlayerStateWithLevel(userId);
  return state;
}

async function loadPlayerStateWithLevel(userId: string): Promise<ProfileRecord | null> {
  const database = getDatabase();
  const profile = await database.gamificationProfile.findUnique({
    select: {
      coins: true,
      currentStreak: true,
      lastActivityDay: true,
      level: true,
      longestStreak: true,
      totalXp: true,
      userId: true,
    },
    where: { userId },
  });
  if (!profile) {
    return null;
  }
  const [userBadges, userAchievements] = await Promise.all([
    database.userBadge.findMany({ select: { badgeId: true }, where: { userId } }),
    database.userAchievement.findMany({
      select: { achievementId: true, progress: true, unlockedAt: true },
      where: { userId },
    }),
  ]);
  const achievementProgress: Record<string, number> = {};
  const unlockedAchievementIds: string[] = [];
  for (const entry of userAchievements) {
    achievementProgress[entry.achievementId] = entry.progress;
    if (entry.unlockedAt !== null) {
      unlockedAchievementIds.push(entry.achievementId);
    }
  }
  return {
    achievementProgress,
    coins: profile.coins,
    currentStreak: profile.currentStreak,
    lastActivityDay: profile.lastActivityDay,
    level: profile.level,
    longestStreak: profile.longestStreak,
    totalXp: profile.totalXp,
    unlockedAchievementIds,
    unlockedBadgeIds: userBadges.map((badge) => badge.badgeId),
    userId: profile.userId,
  };
}

export async function listLedger(userId: string, take = 50): Promise<LedgerRecord[]> {
  return getDatabase().xpLedgerEntry.findMany({
    orderBy: { createdAt: "desc" },
    select: {
      coinDelta: true,
      createdAt: true,
      eventType: true,
      id: true,
      sourceId: true,
      xpDelta: true,
    },
    take,
    where: { userId },
  });
}

export async function listBadgeDefinitions(): Promise<BadgeDefinition[]> {
  const badges = await getDatabase().badge.findMany({
    select: {
      id: true,
      name: true,
      requiredEventType: true,
      requiredStreak: true,
      requiredXp: true,
    },
  });
  return badges.map((badge) => ({
    id: badge.id,
    name: badge.name,
    ...(badge.requiredEventType ? { requiredEventType: badge.requiredEventType } : {}),
    ...(badge.requiredStreak !== null ? { requiredStreak: badge.requiredStreak } : {}),
    ...(badge.requiredXp !== null ? { requiredXp: badge.requiredXp } : {}),
  }));
}

export async function listAchievementDefinitions(): Promise<AchievementDefinition[]> {
  const achievements = await getDatabase().achievement.findMany({
    select: { eventType: true, id: true, name: true, target: true },
  });
  return achievements.map((achievement) => ({
    eventType: achievement.eventType,
    id: achievement.id,
    name: achievement.name,
    target: achievement.target,
  }));
}

export async function listXpRules(): Promise<XpRule[]> {
  const rules = await getDatabase().xpRuleConfig.findMany({
    select: { coins: true, enabled: true, eventType: true, xp: true },
  });
  return rules.map((rule) => ({
    coins: rule.coins,
    enabled: rule.enabled,
    eventType: rule.eventType,
    xp: rule.xp,
  }));
}

export interface UpsertXpRuleInput {
  readonly coins: number;
  readonly enabled: boolean;
  readonly eventType: GamificationEventType;
  readonly xp: number;
}

export async function upsertXpRule(input: UpsertXpRuleInput): Promise<XpRule> {
  const rule = await getDatabase().xpRuleConfig.upsert({
    create: {
      coins: input.coins,
      enabled: input.enabled,
      eventType: input.eventType,
      xp: input.xp,
    },
    select: { coins: true, enabled: true, eventType: true, xp: true },
    update: { coins: input.coins, enabled: input.enabled, xp: input.xp },
    where: { eventType: input.eventType },
  });
  return { coins: rule.coins, enabled: rule.enabled, eventType: rule.eventType, xp: rule.xp };
}

export async function setClassLeaderboardEnabled(classId: string, enabled: boolean): Promise<void> {
  await getDatabase().class.update({
    data: { leaderboardEnabled: enabled },
    where: { id: classId },
  });
}

export interface ApplyEffectsInput {
  readonly effects: GamificationEffects;
  readonly eventType: GamificationEventType;
  readonly sourceId: string;
  readonly userId: string;
}

export type ApplyEffectsOutcome =
  | { readonly duplicate: true }
  | { readonly duplicate: false; readonly level: number; readonly totalXp: number };

/**
 * Persists an engine result atomically. The ledger insert relies on the unique
 * (userId,eventType,sourceId) constraint for idempotency: a duplicate throws
 * P2002 and we report `duplicate: true` without touching the aggregate — so the
 * same event occurrence can never grant a reward twice.
 */
export async function applyEffects(input: ApplyEffectsInput): Promise<ApplyEffectsOutcome> {
  const database = getDatabase();
  const { effects, eventType, sourceId, userId } = input;

  try {
    return await database.$transaction(async (tx) => {
      await tx.xpLedgerEntry.create({
        data: {
          coinDelta: effects.coinsAwarded,
          eventType,
          sourceId,
          userId,
          xpDelta: effects.xpAwarded,
        },
      });

      const profile = await tx.gamificationProfile.upsert({
        create: {
          coins: effects.coinsAwarded,
          currentStreak: effects.streak?.currentStreak ?? 0,
          lastActivityDay: effects.streak?.lastActivityDay ?? null,
          level: effects.levelAfter,
          longestStreak: effects.streak?.longestStreak ?? 0,
          totalXp: effects.totalXpAfter,
          userId,
        },
        select: { level: true, totalXp: true },
        update: {
          coins: { increment: effects.coinsAwarded },
          level: effects.levelAfter,
          totalXp: effects.totalXpAfter,
          ...(effects.streak
            ? {
                currentStreak: effects.streak.currentStreak,
                lastActivityDay: effects.streak.lastActivityDay,
                longestStreak: effects.streak.longestStreak,
              }
            : {}),
        },
        where: { userId },
      });

      for (const badge of effects.unlockedBadges) {
        await tx.userBadge.create({ data: { badgeId: badge.badgeId, userId } });
      }

      for (const progress of effects.achievementProgress) {
        await tx.userAchievement.upsert({
          create: {
            achievementId: progress.achievementId,
            progress: progress.progress,
            unlockedAt: progress.unlocked ? new Date() : null,
            userId,
          },
          update: {
            progress: progress.progress,
            ...(progress.unlocked ? { unlockedAt: new Date() } : {}),
          },
          where: { userId_achievementId: { achievementId: progress.achievementId, userId } },
        });
      }

      return { duplicate: false, level: profile.level, totalXp: profile.totalXp };
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return { duplicate: true };
    }
    throw error;
  }
}

export interface LeaderboardRow {
  readonly displayName: string;
  readonly userId: string;
  readonly xp: number;
}

/** All-time leaderboard rows from the profile aggregate, optionally class-scoped. */
export async function leaderboardAllTime(classId?: string): Promise<LeaderboardRow[]> {
  const database = getDatabase();
  const rows = await database.gamificationProfile.findMany({
    orderBy: { totalXp: "desc" },
    select: { totalXp: true, user: { select: { displayName: true, id: true } } },
    take: 100,
    where: classId
      ? { user: { classMemberships: { some: { classId, status: "ACTIVE" } } } }
      : undefined,
  });
  return rows.map((row) => ({
    displayName: row.user.displayName,
    userId: row.user.id,
    xp: row.totalXp,
  }));
}

/**
 * Windowed leaderboard (weekly/monthly) computed by summing ledger XP within the
 * [since, until) window and grouping by user, optionally class-scoped.
 */
export async function leaderboardWindowed(
  since: Date,
  until: Date,
  classId?: string,
): Promise<LeaderboardRow[]> {
  const database = getDatabase();
  const grouped = await database.xpLedgerEntry.groupBy({
    _sum: { xpDelta: true },
    by: ["userId"],
    where: {
      createdAt: { gte: since, lt: until },
      ...(classId ? { user: { classMemberships: { some: { classId, status: "ACTIVE" } } } } : {}),
    },
  });
  const userIds = grouped.map((row) => row.userId);
  if (userIds.length === 0) {
    return [];
  }
  const users = await database.user.findMany({
    select: { displayName: true, id: true },
    where: { id: { in: userIds } },
  });
  const nameById = new Map(users.map((user) => [user.id, user.displayName]));
  return grouped.map((row) => ({
    displayName: nameById.get(row.userId) ?? "Unknown",
    userId: row.userId,
    xp: row._sum.xpDelta ?? 0,
  }));
}
