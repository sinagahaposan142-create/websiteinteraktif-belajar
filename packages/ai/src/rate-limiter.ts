import { AiError } from "./errors";

/**
 * Fixed-window in-memory rate limiter keyed by an arbitrary string (e.g. a user
 * id). AI generation is expensive, so callers are capped per window. The clock
 * is injectable so behaviour is deterministic in tests (no real time passes).
 *
 * NOTE: this is per-process. A multi-instance deployment would move the counter
 * to a shared store (e.g. Redis); the interface stays identical. Documented as a
 * known limitation.
 */
export interface RateLimiterOptions {
  readonly limit: number;
  readonly windowMs: number;
  readonly now?: () => number;
}

interface WindowState {
  count: number;
  resetAt: number;
}

export class RateLimiter {
  private readonly limit: number;
  private readonly windowMs: number;
  private readonly now: () => number;
  private readonly windows = new Map<string, WindowState>();

  constructor(options: RateLimiterOptions) {
    this.limit = options.limit;
    this.windowMs = options.windowMs;
    this.now = options.now ?? (() => Date.now());
  }

  /**
   * Consumes one unit for `key`. Throws {@link AiError} RATE_LIMITED (with a
   * retry-after hint in seconds) when the window's limit is exhausted.
   */
  consume(key: string): void {
    const current = this.now();
    const state = this.windows.get(key);

    if (!state || current >= state.resetAt) {
      this.windows.set(key, { count: 1, resetAt: current + this.windowMs });
      return;
    }

    if (state.count >= this.limit) {
      const retryAfterSeconds = Math.max(1, Math.ceil((state.resetAt - current) / 1000));
      throw new AiError(
        "RATE_LIMITED",
        "AI request rate limit exceeded. Please try again shortly.",
        retryAfterSeconds,
      );
    }

    state.count += 1;
  }

  /** Remaining allowance in the current window for `key`. */
  remaining(key: string): number {
    const state = this.windows.get(key);
    if (!state || this.now() >= state.resetAt) {
      return this.limit;
    }
    return Math.max(0, this.limit - state.count);
  }
}
