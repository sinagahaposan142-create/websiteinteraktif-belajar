import { describe, expect, it } from "vitest";

import { AiError } from "./errors";
import { RateLimiter } from "./rate-limiter";

describe("RateLimiter", () => {
  it("allows up to the limit within a window", () => {
    const limiter = new RateLimiter({ limit: 3, now: () => 0, windowMs: 60_000 });
    expect(() => {
      limiter.consume("u-1");
      limiter.consume("u-1");
      limiter.consume("u-1");
    }).not.toThrow();
  });

  it("throws RATE_LIMITED with a retry-after hint once exhausted", () => {
    const limiter = new RateLimiter({ limit: 2, now: () => 0, windowMs: 60_000 });
    limiter.consume("u-1");
    limiter.consume("u-1");
    try {
      limiter.consume("u-1");
      throw new Error("expected RATE_LIMITED");
    } catch (error) {
      expect(error).toBeInstanceOf(AiError);
      expect((error as AiError).code).toBe("RATE_LIMITED");
      expect((error as AiError).retryAfterSeconds).toBe(60);
    }
  });

  it("resets after the window elapses", () => {
    let time = 0;
    const limiter = new RateLimiter({ limit: 1, now: () => time, windowMs: 1_000 });
    limiter.consume("u-1");
    expect(() => limiter.consume("u-1")).toThrow();
    time += 1_000;
    expect(() => limiter.consume("u-1")).not.toThrow();
  });

  it("tracks keys independently", () => {
    const limiter = new RateLimiter({ limit: 1, now: () => 0, windowMs: 60_000 });
    limiter.consume("u-1");
    expect(() => limiter.consume("u-2")).not.toThrow();
    expect(limiter.remaining("u-1")).toBe(0);
    expect(limiter.remaining("u-2")).toBe(0);
  });
});
