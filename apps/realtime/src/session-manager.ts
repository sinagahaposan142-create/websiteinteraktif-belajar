/**
 * In-memory registry of live sessions, keyed by game PIN.
 *
 * This is the process-local map the spec calls for: PIN -> live session. It owns
 * PIN allocation (unique among *active* sessions), construction of the pure
 * {@link LiveSession} state machine, and the wall-clock deadline timer handle for
 * each session. Broadcasting is NOT done here — that is the Socket.IO server's
 * job; this class stays transport-agnostic and easy to reason about.
 *
 * It also owns the bookkeeping the TTL sweeper needs — when each session was
 * created, when it was last active, and whether a live host socket is currently
 * bound — so abandoned sessions (host gone, or idle too long) can be reclaimed
 * and their timers cleared. All time comes from the injected {@link Clock}, so
 * the sweep is fully testable without real waiting.
 */
import {
  generateUniquePin,
  LiveSession,
  type Clock,
  type LiveQuestion,
  type LiveScoreOptions,
} from "@belajargratis/live-quiz";

/** Host may be disconnected this long before the session is reclaimed. */
export const DEFAULT_HOST_GRACE_MS = 2 * 60_000;
/** A session with no activity at all for this long is reclaimed. */
export const DEFAULT_IDLE_TIMEOUT_MS = 30 * 60_000;

export interface ManagedSession {
  /** Epoch-ms the session was created (from the injected clock). */
  readonly createdAt: number;
  readonly hostId: string;
  /** Epoch-ms the host socket dropped, or null while a host is connected. */
  hostDisconnectedAt: number | null;
  /** The socket.id of the currently-connected host, or null if none. */
  hostSocketId: string | null;
  /** Epoch-ms of the last host/player activity (from the injected clock). */
  lastActivityAt: number;
  readonly quizId: string;
  readonly session: LiveSession;
  startedAt: Date | null;
  /** Wall-clock handle that auto-ends the open question at its deadline. */
  timer: ReturnType<typeof setTimeout> | null;
}

export interface CreateSessionInput {
  readonly hostId: string;
  readonly questions: readonly LiveQuestion[];
  readonly quizId: string;
  readonly quizTitle: string;
  readonly revealAnswers: boolean;
}

export interface SessionManagerOptions {
  readonly clock: Clock;
  readonly generateId?: () => string;
  /** How long a session may keep a disconnected host before being reclaimed. */
  readonly hostGraceMs?: number;
  /** How long a session may sit with no activity before being reclaimed. */
  readonly idleTimeoutMs?: number;
  readonly pinLength?: number;
  readonly randomInt?: (max: number) => number;
  readonly scoring?: LiveScoreOptions;
}

export class SessionManager {
  private readonly clock: Clock;
  private readonly generateId: () => string;
  private readonly hostGraceMs: number;
  private readonly idleTimeoutMs: number;
  private readonly pinLength: number | undefined;
  private readonly randomInt: ((max: number) => number) | undefined;
  private readonly scoring: LiveScoreOptions | undefined;
  private readonly sessions = new Map<string, ManagedSession>();

  constructor(options: SessionManagerOptions) {
    this.clock = options.clock;
    this.generateId = options.generateId ?? (() => globalThis.crypto.randomUUID());
    this.hostGraceMs = options.hostGraceMs ?? DEFAULT_HOST_GRACE_MS;
    this.idleTimeoutMs = options.idleTimeoutMs ?? DEFAULT_IDLE_TIMEOUT_MS;
    this.pinLength = options.pinLength;
    this.randomInt = options.randomInt;
    this.scoring = options.scoring;
  }

  create(input: CreateSessionInput): ManagedSession {
    const pin = generateUniquePin({
      isTaken: (candidate) => this.sessions.has(candidate),
      length: this.pinLength,
      randomInt: this.randomInt,
    });
    const session = new LiveSession({
      clock: this.clock,
      generateId: this.generateId,
      hostId: input.hostId,
      id: this.generateId(),
      pin,
      questions: input.questions,
      quizId: input.quizId,
      quizTitle: input.quizTitle,
      revealAnswers: input.revealAnswers,
      scoring: this.scoring,
    });
    const now = this.clock.now();
    const managed: ManagedSession = {
      createdAt: now,
      hostDisconnectedAt: null,
      hostId: input.hostId,
      hostSocketId: null,
      lastActivityAt: now,
      quizId: input.quizId,
      session,
      startedAt: null,
      timer: null,
    };
    this.sessions.set(pin, managed);
    return managed;
  }

  get(pin: string): ManagedSession | undefined {
    return this.sessions.get(pin);
  }

  has(pin: string): boolean {
    return this.sessions.has(pin);
  }

  /** Records activity so the idle sweeper does not reclaim a live session. */
  touch(managed: ManagedSession): void {
    managed.lastActivityAt = this.clock.now();
  }

  /** Binds a (re)connected host socket and marks the host present + active. */
  bindHost(managed: ManagedSession, socketId: string): void {
    managed.hostSocketId = socketId;
    managed.hostDisconnectedAt = null;
    managed.lastActivityAt = this.clock.now();
  }

  /**
   * Records that a host socket dropped, starting the grace window. The game is
   * NOT destroyed — players keep playing until a rejoin or the sweeper reclaims
   * an abandoned session. Ignored if a different socket is now the host.
   */
  markHostDisconnected(managed: ManagedSession, socketId: string): void {
    if (managed.hostSocketId !== socketId) {
      return;
    }
    managed.hostSocketId = null;
    managed.hostDisconnectedAt = this.clock.now();
  }

  clearTimer(managed: ManagedSession): void {
    if (managed.timer !== null) {
      clearTimeout(managed.timer);
      managed.timer = null;
    }
  }

  delete(pin: string): void {
    const managed = this.sessions.get(pin);
    if (managed) {
      this.clearTimer(managed);
      this.sessions.delete(pin);
    }
  }

  /**
   * Reclaims abandoned sessions and clears their timers. A session is abandoned
   * when its host has been disconnected past the grace window, OR it has seen no
   * activity at all past the idle timeout (which also covers a lobby that was
   * created and then never used). Returns the reclaimed sessions so the caller
   * can log / notify. Uses the injected clock, so tests drive it deterministically.
   */
  sweep(): ManagedSession[] {
    const now = this.clock.now();
    const reclaimed: ManagedSession[] = [];
    for (const [pin, managed] of this.sessions) {
      const hostAbandoned =
        managed.hostDisconnectedAt !== null && now - managed.hostDisconnectedAt >= this.hostGraceMs;
      const idle = now - managed.lastActivityAt >= this.idleTimeoutMs;
      if (hostAbandoned || idle) {
        this.clearTimer(managed);
        this.sessions.delete(pin);
        reclaimed.push(managed);
      }
    }
    return reclaimed;
  }

  /** Clears every timer and drops all sessions (used on shutdown). */
  clear(): void {
    for (const managed of this.sessions.values()) {
      this.clearTimer(managed);
    }
    this.sessions.clear();
  }

  get size(): number {
    return this.sessions.size;
  }
}
