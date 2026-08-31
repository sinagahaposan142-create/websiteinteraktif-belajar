/**
 * Strongly-typed Socket.IO event maps for the live-quiz service.
 *
 * Event NAMES + payload SHAPES come from the shared @belajargratis/live-quiz
 * protocol so the server and any client cannot drift. Server -> client events
 * are the eight required broadcasts; client -> server events are the host + player
 * commands, each carrying an acknowledgement callback so the caller gets a typed
 * success/error reply.
 *
 * Client payloads are typed here for DX, but they arrive from UNTRUSTED clients
 * and are ALWAYS re-validated at runtime in the handlers (see `guards.ts`).
 */
import type {
  AckResponse,
  AnswerSubmittedPayload,
  FinalResults,
  HostAdvanceResult,
  HostCreatePayload,
  HostCreateResult,
  HostRejoinPayload,
  HostRejoinResult,
  LeaderboardUpdatedPayload,
  PlayerAnswerPayload,
  PlayerAnswerResult,
  PlayerJoinPayload,
  PlayerJoinedPayload,
  PlayerJoinResult,
  PlayerLeftPayload,
  PlayerRejoinPayload,
  PlayerView,
  QuestionEndedPayload,
  QuestionStartedPayload,
  SessionFinishedPayload,
  SessionStartedPayload,
} from "@belajargratis/live-quiz";

export type {
  AckResponse,
  HostAdvanceResult,
  HostCreateResult,
  HostRejoinResult,
  PlayerAnswerResult,
  PlayerJoinResult,
};

export type Ack<T> = (response: AckResponse<T>) => void;

/** SERVER -> CLIENT broadcasts (the eight required events). */
export interface ServerToClientEvents {
  ANSWER_SUBMITTED: (payload: AnswerSubmittedPayload) => void;
  LEADERBOARD_UPDATED: (payload: LeaderboardUpdatedPayload) => void;
  PLAYER_JOINED: (payload: PlayerJoinedPayload) => void;
  PLAYER_LEFT: (payload: PlayerLeftPayload) => void;
  QUESTION_ENDED: (payload: QuestionEndedPayload) => void;
  QUESTION_STARTED: (payload: QuestionStartedPayload) => void;
  SESSION_FINISHED: (payload: SessionFinishedPayload) => void;
  SESSION_STARTED: (payload: SessionStartedPayload) => void;
}

/** CLIENT -> SERVER commands. */
export interface ClientToServerEvents {
  "host:create": (payload: HostCreatePayload, ack: Ack<HostCreateResult>) => void;
  "host:end-question": (ack: Ack<HostAdvanceResult>) => void;
  "host:finish": (ack: Ack<FinalResults>) => void;
  "host:next-question": (ack: Ack<QuestionStartedPayload>) => void;
  "host:rejoin": (payload: HostRejoinPayload, ack: Ack<HostRejoinResult>) => void;
  "host:start": (ack: Ack<SessionStartedPayload>) => void;
  "player:answer": (payload: PlayerAnswerPayload, ack: Ack<PlayerAnswerResult>) => void;
  "player:join": (payload: PlayerJoinPayload, ack: Ack<PlayerJoinResult>) => void;
  "player:rejoin": (payload: PlayerRejoinPayload, ack: Ack<PlayerView>) => void;
}

export interface InterServerEvents {
  ping: () => void;
}

/** Per-connection state the server attaches to each socket. */
export interface SocketData {
  hostUserId?: string;
  pin?: string;
  playerId?: string;
  role?: "host" | "player";
}
