import { describe, expect, it } from "vitest";

import { buildLeaderboard, buildPodium } from "./leaderboard";

describe("buildLeaderboard", () => {
  it("ranks by descending score", () => {
    const board = buildLeaderboard([
      { nickname: "Ana", playerId: "1", score: 10 },
      { nickname: "Budi", playerId: "2", score: 30 },
      { nickname: "Cici", playerId: "3", score: 20 },
    ]);
    expect(board.map((entry) => entry.nickname)).toEqual(["Budi", "Cici", "Ana"]);
    expect(board.map((entry) => entry.rank)).toEqual([1, 2, 3]);
  });

  it("uses competition ranking for ties and breaks order by nickname", () => {
    const board = buildLeaderboard([
      { nickname: "Zed", playerId: "1", score: 50 },
      { nickname: "Ana", playerId: "2", score: 50 },
      { nickname: "Budi", playerId: "3", score: 10 },
    ]);
    // Two players tie at 50 -> both rank 1; next distinct score is rank 3.
    expect(board).toEqual([
      { nickname: "Ana", playerId: "2", rank: 1, score: 50 },
      { nickname: "Zed", playerId: "1", rank: 1, score: 50 },
      { nickname: "Budi", playerId: "3", rank: 3, score: 10 },
    ]);
  });

  it("is deterministic for identical inputs regardless of insertion order", () => {
    const a = buildLeaderboard([
      { nickname: "Ana", playerId: "1", score: 5 },
      { nickname: "Budi", playerId: "2", score: 5 },
    ]);
    const b = buildLeaderboard([
      { nickname: "Budi", playerId: "2", score: 5 },
      { nickname: "Ana", playerId: "1", score: 5 },
    ]);
    expect(a).toEqual(b);
  });
});

describe("buildPodium", () => {
  it("returns the top three", () => {
    const board = buildLeaderboard([
      { nickname: "A", playerId: "1", score: 40 },
      { nickname: "B", playerId: "2", score: 30 },
      { nickname: "C", playerId: "3", score: 20 },
      { nickname: "D", playerId: "4", score: 10 },
    ]);
    const podium = buildPodium(board);
    expect(podium.map((entry) => entry.playerId)).toEqual(["1", "2", "3"]);
  });

  it("returns fewer entries when there are fewer players", () => {
    const board = buildLeaderboard([{ nickname: "Solo", playerId: "1", score: 10 }]);
    expect(buildPodium(board)).toHaveLength(1);
  });
});
