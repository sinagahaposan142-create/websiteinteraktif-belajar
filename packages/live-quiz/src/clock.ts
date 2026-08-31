/**
 * Injectable clock abstraction.
 *
 * The live-quiz state machine is SERVER-AUTHORITATIVE about time: it never reads
 * the wall clock directly and never trusts a client-supplied timestamp. Instead
 * every time-sensitive decision (question deadline, answer lateness, elapsed
 * time used for the speed bonus) is derived from a {@link Clock} handed to the
 * session at construction.
 *
 * Production wires a {@link SystemClock}. Tests wire a {@link ManualClock} so
 * timing is fully deterministic — no `setTimeout`, no real sleeps, no flakiness.
 */
export interface Clock {
  /** Current time in epoch milliseconds. */
  now(): number;
}

/** Real clock backed by `Date.now()`. Used by the running server. */
export class SystemClock implements Clock {
  now(): number {
    return Date.now();
  }
}

/**
 * Deterministic clock for tests. Time only moves when {@link advance} or
 * {@link set} is called, so a test can place an answer precisely before/after a
 * server deadline without any real waiting.
 */
export class ManualClock implements Clock {
  private current: number;

  constructor(start = 0) {
    this.current = start;
  }

  now(): number {
    return this.current;
  }

  /** Moves time forward by `ms` milliseconds. */
  advance(ms: number): void {
    this.current += ms;
  }

  /** Sets the absolute current time to `ms`. */
  set(ms: number): void {
    this.current = ms;
  }
}
