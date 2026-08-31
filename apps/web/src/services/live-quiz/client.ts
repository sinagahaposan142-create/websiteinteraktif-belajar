/**
 * A THIN, typed browser client for the live-quiz Socket.IO service.
 *
 * This is intentionally small: it wraps socket.io-client with the shared
 * @belajargratis/live-quiz protocol so a page/hook can drive the flow
 * (host controls or player actions) with full type-safety, without any live-game
 * UI being baked in here. The server remains authoritative — this client only
 * sends raw answers/commands and renders what it is told; it never computes or
 * sends a score or trusts its own timing.
 *
 * The realtime server is deployed SEPARATELY from the Next app; its URL comes
 * from NEXT_PUBLIC_REALTIME_URL (see {@link resolveRealtimeUrl}).
 */
import {
  LiveQuizCommand,
  LiveQuizEvent,
  type AckResponse,
  type AnswerSubmittedPayload,
  type HostAdvanceResult,
  type HostCreateResult,
  type LeaderboardUpdatedPayload,
  type PlayerAnswerResult,
  type PlayerJoinResult,
  type PlayerJoinedPayload,
  type PlayerLeftPayload,
  type PlayerView,
  type QuestionEndedPayload,
  type QuestionStartedPayload,
  type SessionFinishedPayload,
  type SessionStartedPayload,
} from "@belajargratis/live-quiz";
import { io, type Socket } from "socket.io-client";

/** Payload delivered for each SERVER -> CLIENT broadcast the client listens to. */
export interface LiveQuizEventMap {
  ANSWER_SUBMITTED: AnswerSubmittedPayload;
  LEADERBOARD_UPDATED: LeaderboardUpdatedPayload;
  PLAYER_JOINED: PlayerJoinedPayload;
  PLAYER_LEFT: PlayerLeftPayload;
  QUESTION_ENDED: QuestionEndedPayload;
  QUESTION_STARTED: QuestionStartedPayload;
  SESSION_FINISHED: SessionFinishedPayload;
  SESSION_STARTED: SessionStartedPayload;
}

/** Resolves the realtime server URL from the public env, defaulting to localhost. */
export function resolveRealtimeUrl(): string {
  return process.env.NEXT_PUBLIC_REALTIME_URL ?? "http://localhost:4001";
}

export class LiveQuizClient {
  private readonly socket: Socket;

  constructor(url: string = resolveRealtimeUrl()) {
    this.socket = io(url, { autoConnect: true, transports: ["websocket"] });
  }

  /** Subscribes to a broadcast event; returns an unsubscribe function. */
  on<E extends keyof LiveQuizEventMap>(
    event: E,
    handler: (payload: LiveQuizEventMap[E]) => void,
  ): () => void {
    const listener = (...args: unknown[]): void => {
      handler(args[0] as LiveQuizEventMap[E]);
    };
    // The default socket.io-client Socket types make listener overload resolution
    // awkward for a generic event name; treat on/off through a minimal emitter
    // shape. Payloads are still statically typed via LiveQuizEventMap above.
    const emitter = this.socket as unknown as {
      off(event: string, listener: (...args: unknown[]) => void): void;
      on(event: string, listener: (...args: unknown[]) => void): void;
    };
    emitter.on(event, listener);
    return () => {
      emitter.off(event, listener);
    };
  }

  private emit<T>(event: string, payload?: unknown): Promise<AckResponse<T>> {
    return new Promise((resolve) => {
      const ack = (response: AckResponse<T>): void => {
        resolve(response);
      };
      if (payload === undefined) {
        this.socket.emit(event, ack);
      } else {
        this.socket.emit(event, payload, ack);
      }
    });
  }

  // --- Host controls ----------------------------------------------------

  hostCreate(quizId: string, token: string): Promise<AckResponse<HostCreateResult>> {
    return this.emit(LiveQuizCommand.HOST_CREATE, { quizId, token });
  }

  hostStart(): Promise<AckResponse<SessionStartedPayload>> {
    return this.emit(LiveQuizCommand.HOST_START);
  }

  hostNextQuestion(): Promise<AckResponse<QuestionStartedPayload>> {
    return this.emit(LiveQuizCommand.HOST_NEXT_QUESTION);
  }

  hostEndQuestion(): Promise<AckResponse<HostAdvanceResult>> {
    return this.emit(LiveQuizCommand.HOST_END_QUESTION);
  }

  hostFinish(): Promise<AckResponse<SessionFinishedPayload["results"]>> {
    return this.emit(LiveQuizCommand.HOST_FINISH);
  }

  // --- Player actions ---------------------------------------------------

  playerJoin(pin: string, nickname: string): Promise<AckResponse<PlayerJoinResult>> {
    return this.emit(LiveQuizCommand.PLAYER_JOIN, { nickname, pin });
  }

  playerRejoin(pin: string, rejoinToken: string): Promise<AckResponse<PlayerView>> {
    return this.emit(LiveQuizCommand.PLAYER_REJOIN, { pin, rejoinToken });
  }

  playerAnswer(questionId: string, answer: unknown): Promise<AckResponse<PlayerAnswerResult>> {
    return this.emit(LiveQuizCommand.PLAYER_ANSWER, { answer, questionId });
  }

  disconnect(): void {
    this.socket.disconnect();
  }

  get connected(): boolean {
    return this.socket.connected;
  }
}

export { LiveQuizEvent };
