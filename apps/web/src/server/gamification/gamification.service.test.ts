import { ManualClock } from "@belajargratis/gamification-engine";
import type { AuthenticatedUser } from "@belajargratis/shared-types";
import { beforeEach, describe, expect, it, vi } from "vitest";

import * as repository from "./gamification.repository";
import {
  getLeaderboard,
  getMyProfile,
  recordGamificationEvent,
  setClassLeaderboard,
} from "./gamification.service";

vi.mock("./gamification.repository", () => ({
  applyEffects: vi.fn(),
  findClassById: vi.fn(),
  getProfile: vi.fn(),
  leaderboardAllTime: vi.fn(),
  leaderboardWindowed: vi.fn(),
  listAchievementDefinitions: vi.fn(),
  listBadgeDefinitions: vi.fn(),
  listLedger: vi.fn(),
  listXpRules: vi.fn(),
  loadPlayerState: vi.fn(),
  recordAuditLog: vi.fn(),
  setClassLeaderboardEnabled: vi.fn(),
  upsertXpRule: vi.fn(),
}));

const mocked = vi.mocked(repository);

const emptyState = {
  achievementProgress: {},
  coins: 0,
  currentStreak: 0,
  lastActivityDay: null,
  longestStreak: 0,
  totalXp: 0,
  unlockedAchievementIds: [],
  unlockedBadgeIds: [],
} as const;

const student: AuthenticatedUser = {
  displayName: "Siswa",
  email: "siswa@sekolah.id",
  id: "u-1",
  role: "STUDENT",
  status: "ACTIVE",
};

const teacher: AuthenticatedUser = {
  displayName: "Guru",
  email: "guru@sekolah.id",
  id: "t-1",
  role: "TEACHER",
  status: "ACTIVE",
};

const context = { ipAddress: "127.0.0.1", userAgent: "vitest" };

beforeEach(() => {
  vi.resetAllMocks();
  mocked.loadPlayerState.mockResolvedValue({ ...emptyState });
  mocked.listXpRules.mockResolvedValue([]);
  mocked.listBadgeDefinitions.mockResolvedValue([]);
  mocked.listAchievementDefinitions.mockResolvedValue([]);
});

describe("recordGamificationEvent — XP + ledger", () => {
  it("awards configured XP and persists the effects for a new event", async () => {
    mocked.applyEffects.mockResolvedValue({ duplicate: false, level: 2, totalXp: 100 });

    const result = await recordGamificationEvent("u-1", "QUIZ_COMPLETED", "attempt-1", {
      clock: new ManualClock(Date.parse("2026-03-01T09:00:00Z")),
    });

    expect(result).toEqual({ duplicate: false, level: 2, totalXp: 100, xpAwarded: 100 });
    const applied = mocked.applyEffects.mock.calls[0]?.[0];
    expect(applied?.eventType).toBe("QUIZ_COMPLETED");
    expect(applied?.sourceId).toBe("attempt-1");
    expect(applied?.effects.xpAwarded).toBe(100);
  });

  it("respects an admin rule override (disabled event awards nothing)", async () => {
    mocked.listXpRules.mockResolvedValue([
      { coins: 0, enabled: false, eventType: "QUIZ_COMPLETED", xp: 100 },
    ]);
    mocked.applyEffects.mockResolvedValue({ duplicate: false, level: 1, totalXp: 0 });

    await recordGamificationEvent("u-1", "QUIZ_COMPLETED", "attempt-1");

    expect(mocked.applyEffects.mock.calls[0]?.[0].effects.xpAwarded).toBe(0);
  });
});

describe("recordGamificationEvent — duplicate reward prevention", () => {
  it("does not award XP twice for the same event occurrence", async () => {
    // First processing succeeds; the second time the ledger's unique constraint
    // reports a duplicate and no reward is granted.
    mocked.applyEffects
      .mockResolvedValueOnce({ duplicate: false, level: 2, totalXp: 100 })
      .mockResolvedValueOnce({ duplicate: true });

    const first = await recordGamificationEvent("u-1", "QUIZ_COMPLETED", "attempt-1");
    const second = await recordGamificationEvent("u-1", "QUIZ_COMPLETED", "attempt-1");

    expect(first.xpAwarded).toBe(100);
    expect(second.duplicate).toBe(true);
    expect(second.xpAwarded).toBe(0);
    expect(mocked.applyEffects).toHaveBeenCalledTimes(2);
  });
});

describe("getMyProfile", () => {
  it("derives level/progress from total XP", async () => {
    mocked.getProfile.mockResolvedValue({
      achievementProgress: {},
      coins: 20,
      currentStreak: 3,
      lastActivityDay: "2026-03-01",
      level: 2,
      longestStreak: 5,
      totalXp: 150,
      unlockedAchievementIds: [],
      unlockedBadgeIds: [],
      userId: "u-1",
    });

    const profile = await getMyProfile(student);
    expect(profile.level).toBe(2);
    expect(profile.totalXp).toBe(150);
    expect(profile.xpToNextLevel).toBe(250);
    expect(profile.coins).toBe(20);
  });

  it("returns a zeroed profile for a learner with no activity", async () => {
    mocked.getProfile.mockResolvedValue(null);
    const profile = await getMyProfile(student);
    expect(profile.level).toBe(1);
    expect(profile.totalXp).toBe(0);
  });
});

describe("getLeaderboard", () => {
  it("ranks all-time school-scope rows", async () => {
    mocked.leaderboardAllTime.mockResolvedValue([
      { displayName: "Ani", userId: "u-ani", xp: 500 },
      { displayName: "Budi", userId: "u-budi", xp: 300 },
    ]);

    const board = await getLeaderboard({ period: "all-time", scope: "school" }, student, {
      clock: new ManualClock(0),
    });
    expect(board.map((row) => row.rank)).toEqual([1, 2]);
    expect(mocked.leaderboardWindowed).not.toHaveBeenCalled();
  });

  it("uses the windowed query for weekly period", async () => {
    mocked.leaderboardWindowed.mockResolvedValue([{ displayName: "Ani", userId: "u-ani", xp: 40 }]);
    await getLeaderboard({ period: "weekly", scope: "school" }, student, {
      clock: new ManualClock(Date.parse("2026-03-15T00:00:00Z")),
    });
    expect(mocked.leaderboardWindowed).toHaveBeenCalledTimes(1);
  });

  it("refuses a class leaderboard the teacher has disabled", async () => {
    mocked.findClassById.mockResolvedValue({
      allowSelfLeave: true,
      id: "c-1",
      leaderboardEnabled: false,
      status: "ACTIVE",
      teacherId: "t-1",
    } as never);

    await expect(
      getLeaderboard({ classId: "c-1", period: "all-time", scope: "class" }, student, {
        clock: new ManualClock(0),
      }),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
  });

  it("returns a class-scoped board when enabled", async () => {
    mocked.findClassById.mockResolvedValue({
      allowSelfLeave: true,
      id: "c-1",
      leaderboardEnabled: true,
      status: "ACTIVE",
      teacherId: "t-1",
    } as never);
    mocked.leaderboardAllTime.mockResolvedValue([{ displayName: "Ani", userId: "u-ani", xp: 500 }]);

    const board = await getLeaderboard(
      { classId: "c-1", period: "all-time", scope: "class" },
      student,
      { clock: new ManualClock(0) },
    );
    expect(board).toHaveLength(1);
    expect(mocked.leaderboardAllTime).toHaveBeenCalledWith("c-1");
  });
});

describe("setClassLeaderboard", () => {
  it("lets the owning teacher toggle the leaderboard", async () => {
    mocked.findClassById.mockResolvedValue({
      allowSelfLeave: true,
      id: "c-1",
      leaderboardEnabled: true,
      status: "ACTIVE",
      teacherId: "t-1",
    } as never);

    const result = await setClassLeaderboard("c-1", { enabled: false }, teacher, context);
    expect(result).toEqual({ classId: "c-1", leaderboardEnabled: false });
    expect(mocked.setClassLeaderboardEnabled).toHaveBeenCalledWith("c-1", false);
  });

  it("forbids a teacher who does not own the class", async () => {
    mocked.findClassById.mockResolvedValue({
      allowSelfLeave: true,
      id: "c-1",
      leaderboardEnabled: true,
      status: "ACTIVE",
      teacherId: "someone-else",
    } as never);

    await expect(
      setClassLeaderboard("c-1", { enabled: false }, teacher, context),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(mocked.setClassLeaderboardEnabled).not.toHaveBeenCalled();
  });
});
