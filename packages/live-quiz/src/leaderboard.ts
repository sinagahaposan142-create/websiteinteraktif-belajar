/**
 * Ranking, leaderboard, and podium computation — pure and deterministic.
 *
 * Ties are broken deterministically by nickname (case-insensitive, then raw)
 * so the same inputs always yield the same ordering across server restarts and
 * across test runs. Rank uses standard competition ranking ("1224"): equal
 * scores share a rank and the next distinct score skips accordingly.
 */
import type { LeaderboardEntry, PodiumEntry } from "./types";

export interface RankablePlayer {
  readonly nickname: string;
  readonly playerId: string;
  readonly score: number;
}

function compare(a: RankablePlayer, b: RankablePlayer): number {
  if (b.score !== a.score) {
    return b.score - a.score;
  }
  const byName = a.nickname.localeCompare(b.nickname, "en", { sensitivity: "base" });
  if (byName !== 0) {
    return byName;
  }
  return a.playerId.localeCompare(b.playerId);
}

/**
 * Builds a ranked leaderboard from an unordered set of players. Standard
 * competition ranking: players with the same score share a rank.
 */
export function buildLeaderboard(players: readonly RankablePlayer[]): LeaderboardEntry[] {
  const sorted = [...players].sort(compare);
  const entries: LeaderboardEntry[] = [];
  let lastScore: number | null = null;
  let lastRank = 0;

  sorted.forEach((player, index) => {
    const rank = lastScore !== null && player.score === lastScore ? lastRank : index + 1;
    lastScore = player.score;
    lastRank = rank;
    entries.push({
      nickname: player.nickname,
      playerId: player.playerId,
      rank,
      score: player.score,
    });
  });

  return entries;
}

/**
 * The top-3 podium derived from a leaderboard. Fewer than three players yields a
 * shorter podium; players tied into rank 3 are all included (so a podium may
 * hold more than three entries under ties, which is intentional and honest).
 */
export function buildPodium(leaderboard: readonly LeaderboardEntry[]): PodiumEntry[] {
  return leaderboard
    .filter((entry) => entry.rank <= 3)
    .map((entry) => ({
      nickname: entry.nickname,
      playerId: entry.playerId,
      rank: entry.rank,
      score: entry.score,
    }));
}
