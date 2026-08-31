/**
 * The Socket.IO adapter — a THIN transport layer over the pure state machine.
 *
 * It owns no game rules: it validates untrusted payloads, authenticates the
 * host, drives the {@link SessionManager}/{@link LiveSession}, broadcasts the
 * eight protocol events into the PIN room, and schedules the wall-clock timer
 * that auto-ends a question at the SERVER-owned deadline. All timing authority
 * and scoring live in the pure package; nothing here trusts client timing or
 * scores.
 */
import { createServer, type Server as HttpServer } from "node:http";

import { getLogger, type Logger } from "@belajargratis/logger";
import {
  LiveQuizCommand,
  LiveQuizError,
  LiveQuizEvent,
  type Clock,
  type LiveScoreOptions,
} from "@belajargratis/live-quiz";
import { Server, type Socket } from "socket.io";

import type { ResolveHost } from "./auth";
import {
  parseHostCreate,
  parseHostRejoin,
  parsePlayerAnswer,
  parsePlayerJoin,
  parsePlayerRejoin,
} from "./guards";
import type { LiveQuizRepository } from "./repository";
import { SessionManager, type ManagedSession } from "./session-manager";
import type {
  Ack,
  AckResponse,
  ClientToServerEvents,
  InterServerEvents,
  ServerToClientEvents,
  SocketData,
} from "./protocol";

export interface RealtimeServerDependencies {
  readonly clock: Clock;
  readonly cors?: { readonly origin: string | string[] | boolean };
  readonly generateId?: () => string;
  /** How long a disconnected host is tolerated before the session is reclaimed. */
  readonly hostGraceMs?: number;
  /** How long a session may sit idle before the sweeper reclaims it. */
  readonly idleTimeoutMs?: number;
  readonly logger?: Logger;
  readonly pinLength?: number;
  readonly randomInt?: (max: number) => number;
  readonly repository: LiveQuizRepository;
  readonly resolveHost: ResolveHost;
  readonly scoring?: LiveScoreOptions;
  /**
   * How often the abandoned-session sweeper runs, in ms. Defaults to 60s; set to
   * 0 to disable the interval (tests drive {@link SessionManager.sweep} directly).
   */
  readonly sweepIntervalMs?: number;
}

export interface RealtimeServer {
  readonly close: () => Promise<void>;
  readonly httpServer: HttpServer;
  readonly io: Server<ClientToServerEvents, ServerToClientEvents, InterServerEvents, SocketData>;
  readonly manager: SessionManager;
}

type LiveSocket = Socket<ClientToServerEvents, ServerToClientEvents, InterServerEvents, SocketData>;

type LiveIo = Server<ClientToServerEvents, ServerToClientEvents, InterServerEvents, SocketData>;

function reply<T>(ack: Ack<T> | undefined, response: AckResponse<T>): void {
  if (typeof ack === "function") {
    ack(response);
  }
}

function ackOk<T>(ack: Ack<T> | undefined, data: T): void {
  reply(ack, { data, ok: true });
}

function ackError<T>(ack: Ack<T> | undefined, code: string, message: string): void {
  reply(ack, { error: { code, message }, ok: false });
}

function errorCode(error: unknown): { code: string; message: string } {
  if (error instanceof LiveQuizError) {
    return { code: error.code, message: error.message };
  }
  return { code: "INTERNAL", message: "Unexpected server error." };
}

export function createRealtimeServer(deps: RealtimeServerDependencies): RealtimeServer {
  const logger = deps.logger ?? getLogger().child({ service: "realtime" });
  const httpServer = createServer();
  const io: LiveIo = new Server(httpServer, {
    // Fail-closed by default: when no explicit origin is supplied we DISABLE
    // cross-origin access rather than allowing `*`. Production wires an explicit
    // allow-list derived from the app URL (see config.resolveCorsOrigin).
    cors: { origin: deps.cors ? deps.cors.origin : false },
  });
  const manager = new SessionManager({
    clock: deps.clock,
    generateId: deps.generateId,
    hostGraceMs: deps.hostGraceMs,
    idleTimeoutMs: deps.idleTimeoutMs,
    pinLength: deps.pinLength,
    randomInt: deps.randomInt,
    scoring: deps.scoring,
  });

  /** Closes the open question and broadcasts the reveal + fresh leaderboard. */
  function endQuestion(managed: ManagedSession): void {
    if (managed.session.getPhase() !== "asking") {
      return;
    }
    manager.clearTimer(managed);
    const closed = managed.session.endQuestion();
    io.to(managed.session.pin).emit(LiveQuizEvent.QUESTION_ENDED, {
      questionId: closed.result.questionId,
      result: closed.result,
    });
    io.to(managed.session.pin).emit(LiveQuizEvent.LEADERBOARD_UPDATED, {
      leaderboard: closed.leaderboard,
    });
  }

  /** Arms the wall-clock timer that auto-ends the question at its deadline. */
  function scheduleDeadline(managed: ManagedSession, deadline: number): void {
    manager.clearTimer(managed);
    const delay = Math.max(0, deadline - deps.clock.now());
    managed.timer = setTimeout(() => {
      endQuestion(managed);
    }, delay);
  }

  /** Resolves the session this socket hosts, or null if it is not the host. */
  function hostSession(socket: LiveSocket): ManagedSession | null {
    if (socket.data.role !== "host" || !socket.data.pin) {
      return null;
    }
    const managed = manager.get(socket.data.pin);
    if (!managed || managed.hostId !== socket.data.hostUserId) {
      return null;
    }
    // Any host command counts as activity, keeping the sweeper away.
    manager.touch(managed);
    return managed;
  }

  io.on("connection", (socket: LiveSocket) => {
    socket.on(LiveQuizCommand.HOST_CREATE, (payload, ack) => {
      void (async () => {
        const parsed = parseHostCreate(payload);
        if (!parsed) {
          ackError(ack, "VALIDATION", "quizId and token are required.");
          return;
        }
        try {
          const identity = await deps.resolveHost(parsed.token);
          if (!identity) {
            ackError(ack, "UNAUTHORIZED", "You are not allowed to host a live quiz.");
            return;
          }
          const quiz = await deps.repository.loadQuizForHost(parsed.quizId, identity.userId);
          if (!quiz) {
            ackError(ack, "NOT_FOUND", "Quiz not found, not owned by you, or empty.");
            return;
          }
          const managed = manager.create({
            hostId: identity.userId,
            questions: quiz.questions,
            quizId: parsed.quizId,
            quizTitle: quiz.title,
            revealAnswers: quiz.revealAnswers,
          });
          manager.bindHost(managed, socket.id);
          socket.data.role = "host";
          socket.data.pin = managed.session.pin;
          socket.data.hostUserId = identity.userId;
          await socket.join(managed.session.pin);
          ackOk(ack, {
            pin: managed.session.pin,
            questionCount: managed.session.getQuestionCount(),
            quizTitle: quiz.title,
            sessionId: managed.session.id,
          });
          logger.info({ pin: managed.session.pin, quizId: parsed.quizId }, "Live session created");
        } catch (error) {
          logger.error({ err: error }, "host:create failed");
          ackError(ack, "INTERNAL", "Could not create the session.");
        }
      })();
    });

    socket.on(LiveQuizCommand.HOST_REJOIN, (payload, ack) => {
      void (async () => {
        const parsed = parseHostRejoin(payload);
        if (!parsed) {
          ackError(ack, "VALIDATION", "pin and token are required.");
          return;
        }
        try {
          // Re-authorize with the SAME checks as host:create — hashed platform
          // token + `live-quiz:host:own` (via resolveHost), session ownership,
          // and quiz ownership — never trusting any client-provided identity.
          const identity = await deps.resolveHost(parsed.token);
          if (!identity) {
            ackError(ack, "UNAUTHORIZED", "You are not allowed to host a live quiz.");
            return;
          }
          const managed = manager.get(parsed.pin);
          if (!managed) {
            ackError(ack, "NOT_FOUND", "No live game with that PIN.");
            return;
          }
          if (managed.hostId !== identity.userId) {
            ackError(ack, "FORBIDDEN", "You are not the host of this session.");
            return;
          }
          const quiz = await deps.repository.loadQuizForHost(managed.quizId, identity.userId);
          if (!quiz) {
            ackError(ack, "FORBIDDEN", "Quiz not found or no longer owned by you.");
            return;
          }
          manager.bindHost(managed, socket.id);
          socket.data.role = "host";
          socket.data.pin = managed.session.pin;
          socket.data.hostUserId = identity.userId;
          await socket.join(managed.session.pin);
          ackOk(ack, {
            connectedPlayerCount: managed.session.getConnectedCount(),
            phase: managed.session.getPhase(),
            pin: managed.session.pin,
            questionCount: managed.session.getQuestionCount(),
            quizTitle: managed.session.quizTitle,
            sessionId: managed.session.id,
          });
          logger.info({ pin: managed.session.pin }, "Host rejoined live session");
        } catch (error) {
          logger.error({ err: error }, "host:rejoin failed");
          ackError(ack, "INTERNAL", "Could not rejoin the session.");
        }
      })();
    });

    socket.on(LiveQuizCommand.HOST_START, (ack) => {
      const managed = hostSession(socket);
      if (!managed) {
        ackError(ack, "FORBIDDEN", "You are not hosting a session.");
        return;
      }
      try {
        const started = managed.session.start();
        managed.startedAt = new Date(deps.clock.now());
        const payload = {
          questionCount: started.questionCount,
          sessionId: managed.session.id,
        };
        io.to(managed.session.pin).emit(LiveQuizEvent.SESSION_STARTED, payload);
        ackOk(ack, payload);
      } catch (error) {
        const { code, message } = errorCode(error);
        ackError(ack, code, message);
      }
    });

    socket.on(LiveQuizCommand.HOST_NEXT_QUESTION, (ack) => {
      const managed = hostSession(socket);
      if (!managed) {
        ackError(ack, "FORBIDDEN", "You are not hosting a session.");
        return;
      }
      try {
        const open = managed.session.nextQuestion();
        const payload = {
          deadline: open.deadline,
          question: open.question,
          startedAt: open.startedAt,
        };
        io.to(managed.session.pin).emit(LiveQuizEvent.QUESTION_STARTED, payload);
        scheduleDeadline(managed, open.deadline);
        ackOk(ack, payload);
      } catch (error) {
        const { code, message } = errorCode(error);
        ackError(ack, code, message);
      }
    });

    socket.on(LiveQuizCommand.HOST_END_QUESTION, (ack) => {
      const managed = hostSession(socket);
      if (!managed) {
        ackError(ack, "FORBIDDEN", "You are not hosting a session.");
        return;
      }
      if (managed.session.getPhase() !== "asking") {
        ackError(ack, "INVALID_STATE", "No question is currently open.");
        return;
      }
      endQuestion(managed);
      ackOk(ack, { hasNextQuestion: managed.session.hasNextQuestion() });
    });

    socket.on(LiveQuizCommand.HOST_FINISH, (ack) => {
      const managed = hostSession(socket);
      if (!managed) {
        ackError(ack, "FORBIDDEN", "You are not hosting a session.");
        return;
      }
      const results = managed.session.finish();
      manager.clearTimer(managed);
      io.to(managed.session.pin).emit(LiveQuizEvent.LEADERBOARD_UPDATED, {
        leaderboard: results.leaderboard,
      });
      io.to(managed.session.pin).emit(LiveQuizEvent.SESSION_FINISHED, { results });
      ackOk(ack, results);
      const pin = managed.session.pin;
      void deps.repository
        .persistFinalResults({
          endedAt: new Date(deps.clock.now()),
          hostId: managed.hostId,
          pin,
          quizId: managed.quizId,
          results,
          startedAt: managed.startedAt,
        })
        .then(() => {
          // Only drop the in-memory session once its scoreboard is safely stored.
          manager.delete(pin);
        })
        .catch((error: unknown) => {
          // Persistence failed: KEEP the finished session in memory so nothing is
          // silently lost. The host can retry `host:finish` (finish() is
          // idempotent), and the TTL sweeper reclaims it if it stays abandoned.
          logger.error(
            { err: error, pin },
            "Failed to persist final results; session retained for retry",
          );
        });
    });

    socket.on(LiveQuizCommand.PLAYER_JOIN, (payload, ack) => {
      const parsed = parsePlayerJoin(payload);
      if (!parsed) {
        ackError(ack, "VALIDATION", "A pin and nickname are required.");
        return;
      }
      const managed = manager.get(parsed.pin);
      if (!managed) {
        ackError(ack, "NOT_FOUND", "No live game with that PIN.");
        return;
      }
      try {
        const join = managed.session.addPlayer(parsed.nickname);
        manager.touch(managed);
        socket.data.role = "player";
        socket.data.pin = parsed.pin;
        socket.data.playerId = join.playerId;
        void socket.join(parsed.pin);
        io.to(parsed.pin).emit(LiveQuizEvent.PLAYER_JOINED, {
          nickname: parsed.nickname.trim(),
          playerCount: join.playerCount,
          playerId: join.playerId,
        });
        ackOk(ack, {
          playerCount: join.playerCount,
          playerId: join.playerId,
          rejoinToken: join.rejoinToken,
        });
      } catch (error) {
        const { code, message } = errorCode(error);
        ackError(ack, code, message);
      }
    });

    socket.on(LiveQuizCommand.PLAYER_REJOIN, (payload, ack) => {
      const parsed = parsePlayerRejoin(payload);
      if (!parsed) {
        ackError(ack, "VALIDATION", "A pin and rejoin token are required.");
        return;
      }
      const managed = manager.get(parsed.pin);
      if (!managed) {
        ackError(ack, "NOT_FOUND", "No live game with that PIN.");
        return;
      }
      try {
        const view = managed.session.reconnect(parsed.rejoinToken);
        socket.data.role = "player";
        socket.data.pin = parsed.pin;
        socket.data.playerId = view.playerId;
        void socket.join(parsed.pin);
        ackOk(ack, view);
      } catch (error) {
        const { code, message } = errorCode(error);
        ackError(ack, code, message);
      }
    });

    socket.on(LiveQuizCommand.PLAYER_ANSWER, (payload, ack) => {
      const parsed = parsePlayerAnswer(payload);
      if (!parsed) {
        ackError(ack, "VALIDATION", "A questionId is required.");
        return;
      }
      if (socket.data.role !== "player" || !socket.data.pin || !socket.data.playerId) {
        ackError(ack, "FORBIDDEN", "You have not joined a game.");
        return;
      }
      const managed = manager.get(socket.data.pin);
      if (!managed) {
        ackError(ack, "NOT_FOUND", "Your game is no longer active.");
        return;
      }
      try {
        const result = managed.session.submitAnswer(
          socket.data.playerId,
          parsed.questionId,
          parsed.answer,
        );
        manager.touch(managed);
        io.to(managed.session.pin).emit(LiveQuizEvent.ANSWER_SUBMITTED, {
          answeredCount: result.answeredCount,
          playerId: socket.data.playerId,
          questionId: parsed.questionId,
          totalPlayers: result.totalPlayers,
        });
        ackOk(ack, { outcome: result.outcome });
        // Auto-close the question the instant every connected player has answered.
        if (managed.session.allConnectedAnswered()) {
          endQuestion(managed);
        }
      } catch (error) {
        const { code, message } = errorCode(error);
        ackError(ack, code, message);
      }
    });

    socket.on("disconnect", () => {
      if (!socket.data.pin) {
        return;
      }
      const managed = manager.get(socket.data.pin);
      if (!managed) {
        return;
      }
      // A host dropping does NOT end the game: players keep playing. We start the
      // grace window; the host can `host:rejoin`, and the sweeper reclaims the
      // session only if it stays abandoned.
      if (socket.data.role === "host") {
        manager.markHostDisconnected(managed, socket.id);
        return;
      }
      if (socket.data.role !== "player" || !socket.data.playerId) {
        return;
      }
      const left = managed.session.disconnectPlayer(socket.data.playerId);
      if (left) {
        io.to(socket.data.pin).emit(LiveQuizEvent.PLAYER_LEFT, {
          nickname: left.nickname,
          playerCount: left.playerCount,
          playerId: socket.data.playerId,
        });
      }
    });
  });

  // Periodic sweep of abandoned sessions (host gone past grace, or idle too
  // long). Uses the injected clock via SessionManager.sweep, so tests advance a
  // ManualClock and call sweep() directly instead of waiting for this interval.
  const sweepIntervalMs = deps.sweepIntervalMs ?? 60_000;
  let sweepTimer: ReturnType<typeof setInterval> | null = null;
  if (sweepIntervalMs > 0) {
    sweepTimer = setInterval(() => {
      for (const reclaimed of manager.sweep()) {
        logger.info(
          { pin: reclaimed.session.pin },
          "Reclaimed abandoned live session (host gone or idle)",
        );
      }
    }, sweepIntervalMs);
    // Do not keep the process alive solely for the sweeper.
    sweepTimer.unref?.();
  }

  return {
    close: async () => {
      if (sweepTimer !== null) {
        clearInterval(sweepTimer);
        sweepTimer = null;
      }
      manager.clear();
      await new Promise<void>((resolve) => {
        io.close(() => {
          resolve();
        });
      });
    },
    httpServer,
    io,
    manager,
  };
}
