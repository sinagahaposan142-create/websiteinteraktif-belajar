"use client";

/**
 * A minimal React hook wrapping {@link LiveQuizClient}.
 *
 * It owns the socket connection lifecycle and exposes the current live view
 * (question, leaderboard, phase) plus the host/player command methods, so a page
 * can render the flow without re-implementing socket plumbing. This is a
 * demonstrable thin client, NOT an elaborate live-game UI.
 */
import type {
  FinalResults,
  LeaderboardEntry,
  PublicQuestion,
  PublicQuestionResult,
} from "@belajargratis/live-quiz";
import { useEffect, useMemo, useState } from "react";

import { LiveQuizClient } from "./client";

export type LiveQuizPhase = "connecting" | "finished" | "lobby" | "question" | "reviewing";

export interface LiveQuizState {
  readonly deadline: number | null;
  readonly finalResults: FinalResults | null;
  readonly leaderboard: readonly LeaderboardEntry[];
  readonly lastResult: PublicQuestionResult | null;
  readonly phase: LiveQuizPhase;
  readonly playerCount: number;
  readonly question: PublicQuestion | null;
}

export interface UseLiveQuiz extends LiveQuizState {
  readonly client: LiveQuizClient;
}

const INITIAL: LiveQuizState = {
  deadline: null,
  finalResults: null,
  lastResult: null,
  leaderboard: [],
  phase: "connecting",
  playerCount: 0,
  question: null,
};

export function useLiveQuiz(url?: string): UseLiveQuiz {
  // Lazy initializer: the client is constructed exactly once for the lifetime of
  // the hook, without touching a ref during render.
  const [client] = useState(() => new LiveQuizClient(url));
  const [state, setState] = useState<LiveQuizState>(INITIAL);

  useEffect(() => {
    const unsubscribers = [
      client.on("PLAYER_JOINED", (payload) => {
        setState((prev) => ({
          ...prev,
          phase: prev.phase === "connecting" ? "lobby" : prev.phase,
          playerCount: payload.playerCount,
        }));
      }),
      client.on("PLAYER_LEFT", (payload) => {
        setState((prev) => ({ ...prev, playerCount: payload.playerCount }));
      }),
      client.on("SESSION_STARTED", () => {
        setState((prev) => ({ ...prev, phase: "reviewing" }));
      }),
      client.on("QUESTION_STARTED", (payload) => {
        setState((prev) => ({
          ...prev,
          deadline: payload.deadline,
          phase: "question",
          question: payload.question,
        }));
      }),
      client.on("QUESTION_ENDED", (payload) => {
        setState((prev) => ({
          ...prev,
          deadline: null,
          lastResult: payload.result,
          phase: "reviewing",
        }));
      }),
      client.on("LEADERBOARD_UPDATED", (payload) => {
        setState((prev) => ({ ...prev, leaderboard: payload.leaderboard }));
      }),
      client.on("SESSION_FINISHED", (payload) => {
        setState((prev) => ({
          ...prev,
          finalResults: payload.results,
          leaderboard: payload.results.leaderboard,
          phase: "finished",
        }));
      }),
    ];

    return () => {
      for (const unsubscribe of unsubscribers) {
        unsubscribe();
      }
      client.disconnect();
    };
  }, [client]);

  return useMemo(() => ({ ...state, client }), [state, client]);
}
