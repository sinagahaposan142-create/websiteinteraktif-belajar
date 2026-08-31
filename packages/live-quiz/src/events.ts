/**
 * The live-quiz real-time event protocol.
 *
 * This module is the SINGLE source of truth for event names + payload shapes,
 * shared by the Socket.IO server (apps/realtime) and any client (the browser
 * hook in apps/web). It has zero runtime dependencies so both sides import the
 * exact same contract and cannot drift.
 *
 * There are two directions:
 *
 * - {@link LiveQuizEvent} — the eight SERVER -> CLIENT broadcast events required
 *   by the spec. These are what the server emits into a session room.
 * - {@link LiveQuizCommand} — CLIENT -> SERVER commands (host controls + player
 *   actions). These carry no authority: the server validates every command and
 *   never trusts client-sent scores or timing.
 */
import type {
  FinalResults,
  LeaderboardEntry,
  LiveSessionPhase,
  PlayerAnswerOutcome,
  PublicQuestion,
  PublicQuestionResult,
} from "./types";

/**
 * The eight required SERVER -> CLIENT broadcast events. Emitted into the room
 * keyed by the session PIN.
 */
export const LiveQuizEvent = {
  /** A question closed: reveal + final per-question scoring becomes available. */
  ANSWER_SUBMITTED: "ANSWER_SUBMITTED",
  /** Standings changed (emitted right after a question ends and on finish). */
  LEADERBOARD_UPDATED: "LEADERBOARD_UPDATED",
  /** A player joined the lobby. */
  PLAYER_JOINED: "PLAYER_JOINED",
  /** A player left / disconnected. */
  PLAYER_LEFT: "PLAYER_LEFT",
  /** A question opened; carries the server-owned deadline. */
  QUESTION_ENDED: "QUESTION_ENDED",
  /** A player's answer was accepted (no correctness/score leaked to others). */
  QUESTION_STARTED: "QUESTION_STARTED",
  /** The whole session finished: final scores, ranking, podium, summary. */
  SESSION_FINISHED: "SESSION_FINISHED",
  /** The host started the game (lobby closed, play begins). */
  SESSION_STARTED: "SESSION_STARTED",
} as const;

export type LiveQuizEventName = (typeof LiveQuizEvent)[keyof typeof LiveQuizEvent];

/** CLIENT -> SERVER commands. */
export const LiveQuizCommand = {
  /** Teacher creates a live session for a quiz they own; replies with the PIN. */
  HOST_CREATE: "host:create",
  /** Host closes the currently open question early. */
  HOST_END_QUESTION: "host:end-question",
  /** Host ends the session and triggers final scoring + persistence. */
  HOST_FINISH: "host:finish",
  /** Host opens the next question. */
  HOST_NEXT_QUESTION: "host:next-question",
  /** Reconnecting host re-binds to their existing session (re-authorized). */
  HOST_REJOIN: "host:rejoin",
  /** Host starts the game (closes the lobby); emits SESSION_STARTED. */
  HOST_START: "host:start",
  /** Player submits an answer for the active question. */
  PLAYER_ANSWER: "player:answer",
  /** Anonymous player joins with a PIN + nickname. */
  PLAYER_JOIN: "player:join",
  /** Disconnected player rejoins with their stable rejoin token. */
  PLAYER_REJOIN: "player:rejoin",
} as const;

export type LiveQuizCommandName = (typeof LiveQuizCommand)[keyof typeof LiveQuizCommand];

// --- SERVER -> CLIENT payloads -----------------------------------------

export interface PlayerJoinedPayload {
  readonly nickname: string;
  readonly playerCount: number;
  readonly playerId: string;
}

export interface PlayerLeftPayload {
  readonly nickname: string;
  readonly playerCount: number;
  readonly playerId: string;
}

export interface SessionStartedPayload {
  readonly questionCount: number;
  readonly sessionId: string;
}

export interface QuestionStartedPayload {
  /** Absolute epoch-ms deadline owned by the server; clients only display it. */
  readonly deadline: number;
  readonly question: PublicQuestion;
  /** Absolute epoch-ms the question opened, from the server clock. */
  readonly startedAt: number;
}

/**
 * Broadcast when any player answers. Deliberately carries NO correctness and NO
 * score — only progress counters — so nothing is leaked mid-question.
 */
export interface AnswerSubmittedPayload {
  readonly answeredCount: number;
  readonly playerId: string;
  readonly questionId: string;
  readonly totalPlayers: number;
}

export interface QuestionEndedPayload {
  readonly questionId: string;
  readonly result: PublicQuestionResult;
}

export interface LeaderboardUpdatedPayload {
  readonly leaderboard: readonly LeaderboardEntry[];
}

export interface SessionFinishedPayload {
  readonly results: FinalResults;
}

// --- CLIENT -> SERVER command payloads ---------------------------------

export interface HostCreatePayload {
  /** Opaque platform session token proving the caller is the owning teacher. */
  readonly quizId: string;
  readonly token: string;
}

export interface HostRejoinPayload {
  /** The PIN of the session to resume. */
  readonly pin: string;
  /** The SAME opaque platform session token used to create the session. */
  readonly token: string;
}

export interface PlayerJoinPayload {
  readonly nickname: string;
  readonly pin: string;
}

export interface PlayerRejoinPayload {
  readonly pin: string;
  readonly rejoinToken: string;
}

export interface PlayerAnswerPayload {
  /** The raw answer; its shape depends on the question type. Never a score. */
  readonly answer: unknown;
  readonly questionId: string;
}

// --- Acknowledgement (request/reply) contracts -------------------------

/**
 * The reply shape for every command's acknowledgement callback. A successful
 * ack carries typed `data`; a failure carries a stable `error` code + message.
 * Shared so the server and any client agree on the request/reply envelope.
 */
export type AckResponse<T> =
  | { readonly data: T; readonly ok: true }
  | { readonly error: { readonly code: string; readonly message: string }; readonly ok: false };

export interface HostCreateResult {
  readonly pin: string;
  readonly questionCount: number;
  readonly quizTitle: string;
  readonly sessionId: string;
}

/**
 * Reply to a successful `host:rejoin`: the same identifying fields as
 * {@link HostCreateResult} plus the CURRENT phase so the host UI can repaint
 * (still in the lobby, mid-question, reviewing, or finished).
 */
export interface HostRejoinResult {
  readonly connectedPlayerCount: number;
  readonly phase: LiveSessionPhase;
  readonly pin: string;
  readonly questionCount: number;
  readonly quizTitle: string;
  readonly sessionId: string;
}

export interface HostAdvanceResult {
  readonly hasNextQuestion: boolean;
}

export interface PlayerJoinResult {
  readonly playerCount: number;
  readonly playerId: string;
  readonly rejoinToken: string;
}

export interface PlayerAnswerResult {
  readonly outcome: PlayerAnswerOutcome;
}
