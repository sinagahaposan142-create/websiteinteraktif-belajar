/**
 * Leaderboard ranking — pure and deterministic.
 *
 * Standard competition ranking ("1224"): equal XP shares a rank and the next
 * distinct XP skips accordingly. Ties are broken deterministically by display
 * name (case-insensitive) then userId, so identical inputs always produce an
 * identical ordering across runs. Scope filtering (class/school/weekly/monthly/
 * all-time) is the caller's responsibility — this function ranks whatever
 * candidate set it is given, which keeps it trivially testable.
 */
import type { LeaderboardCandidate, LeaderboardEntry } from "./types";

function compare(a: LeaderboardCandidate, b: LeaderboardCandidate): number {
  if (b.xp !== a.xp) {
    return b.xp - a.xp;
  }
  const byName = a.displayName.localeCompare(b.displayName, "en", { sensitivity: "base" });
  if (byName !== 0) {
    return byName;
  }
  return a.userId.localeCompare(b.userId);
}

export function buildLeaderboard(candidates: readonly LeaderboardCandidate[]): LeaderboardEntry[] {
  const sorted = [...candidates].sort(compare);
  const entries: LeaderboardEntry[] = [];
  let lastXp: number | null = null;
  let lastRank = 0;

  sorted.forEach((candidate, index) => {
    const rank = lastXp !== null && candidate.xp === lastXp ? lastRank : index + 1;
    lastXp = candidate.xp;
    lastRank = rank;
    entries.push({
      displayName: candidate.displayName,
      rank,
      userId: candidate.userId,
      xp: candidate.xp,
    });
  });

  return entries;
}
