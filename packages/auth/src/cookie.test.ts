import { describe, expect, it } from "vitest";

import {
  buildClearedSessionCookieAttributes,
  buildSessionCookieAttributes,
} from "./cookie";

describe("session cookie attributes", () => {
  it("builds hardened attributes with a max-age derived from the TTL", () => {
    const attributes = buildSessionCookieAttributes({
      name: "bg_session",
      secure: true,
      ttlHours: 2,
    });
    expect(attributes).toEqual({
      httpOnly: true,
      maxAge: 7_200,
      path: "/",
      sameSite: "lax",
      secure: true,
    });
  });

  it("builds a cleared cookie with zero max-age", () => {
    const attributes = buildClearedSessionCookieAttributes({ secure: false });
    expect(attributes.maxAge).toBe(0);
    expect(attributes.httpOnly).toBe(true);
    expect(attributes.secure).toBe(false);
  });
});
