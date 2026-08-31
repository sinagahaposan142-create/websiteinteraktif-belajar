/**
 * Injectable clock abstraction.
 *
 * Streak evaluation, daily-login windows, and weekly/monthly leaderboard
 * boundaries are all time-sensitive. The engine never reads the wall clock
 * directly and never trusts a client-supplied timestamp: every time-dependent
 * decision is derived from a {@link Clock} handed to the caller. Production
 * wires a {@link SystemClock}; tests wire a {@link ManualClock} so behaviour is
 * fully deterministic with no real sleeps.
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

/** Deterministic clock for tests. Time moves only via {@link advance}/{@link set}. */
export class ManualClock implements Clock {
  private current: number;

  constructor(start = 0) {
    this.current = start;
  }

  now(): number {
    return this.current;
  }

  advance(ms: number): void {
    this.current += ms;
  }

  set(ms: number): void {
    this.current = ms;
  }
}
