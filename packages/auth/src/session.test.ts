import { describe, expect, it } from "vitest";

import {
  computeResetExpiry,
  computeSessionExpiry,
  isExpired,
  sessionNeedsRefresh,
} from "./session";

const now = new Date("2026-01-01T00:00:00.000Z");

describe("session timing", () => {
  it("computes session expiry from a TTL in hours", () => {
    expect(computeSessionExpiry(24, now).toISOString()).toBe("2026-01-02T00:00:00.000Z");
  });

  it("computes reset expiry from a TTL in minutes", () => {
    expect(computeResetExpiry(60, now).toISOString()).toBe("2026-01-01T01:00:00.000Z");
  });

  it("detects expiry inclusive of the boundary", () => {
    expect(isExpired(new Date("2025-12-31T23:59:59.000Z"), now)).toBe(true);
    expect(isExpired(now, now)).toBe(true);
    expect(isExpired(new Date("2026-01-01T00:00:01.000Z"), now)).toBe(false);
  });

  it("flags sessions idle beyond the refresh window", () => {
    const lastUsed = new Date("2025-12-31T00:00:00.000Z");
    expect(sessionNeedsRefresh(lastUsed, 24, now)).toBe(true);
    const recent = new Date("2025-12-31T12:00:00.000Z");
    expect(sessionNeedsRefresh(recent, 24, now)).toBe(false);
  });
});
