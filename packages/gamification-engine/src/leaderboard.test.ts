import { describe, expect, it } from "vitest";

import { buildLeaderboard } from "./leaderboard";
import type { LeaderboardCandidate } from "./types";

const candidates: readonly LeaderboardCandidate[] = [
  { displayName: "Budi", userId: "u-budi", xp: 300 },
  { displayName: "Ani", userId: "u-ani", xp: 500 },
  { displayName: "Citra", userId: "u-citra", xp: 300 },
  { displayName: "Dewi", userId: "u-dewi", xp: 100 },
];

describe("leaderboard ranking", () => {
  it("orders by XP descending", () => {
    const board = buildLeaderboard(candidates);
    expect(board.map((entry) => entry.userId)).toEqual(["u-ani", "u-budi", "u-citra", "u-dewi"]);
  });

  it("uses standard competition ranking for ties (1,2,2,4)", () => {
    const board = buildLeaderboard(candidates);
    expect(board.map((entry) => entry.rank)).toEqual([1, 2, 2, 4]);
  });

  it("breaks ties deterministically by display name", () => {
    // Budi and Citra both have 300 XP; "Budi" sorts before "Citra".
    const board = buildLeaderboard(candidates);
    const tied = board.filter((entry) => entry.xp === 300).map((entry) => entry.displayName);
    expect(tied).toEqual(["Budi", "Citra"]);
  });

  it("does not mutate the input array", () => {
    const input = [...candidates];
    buildLeaderboard(input);
    expect(input.map((entry) => entry.userId)).toEqual(["u-budi", "u-ani", "u-citra", "u-dewi"]);
  });

  it("returns an empty board for no candidates", () => {
    expect(buildLeaderboard([])).toEqual([]);
  });
});
