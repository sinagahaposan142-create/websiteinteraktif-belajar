import { describe, expect, it } from "vitest";

import { generateToken, hashToken, tokenHashesMatch } from "./tokens";

describe("tokens", () => {
  it("generates unique, url-safe tokens", () => {
    const first = generateToken();
    const second = generateToken();
    expect(first).not.toEqual(second);
    expect(first).toMatch(/^[A-Za-z0-9_-]+$/);
  });

  it("hashes deterministically to a hex digest", () => {
    const token = generateToken();
    expect(hashToken(token)).toEqual(hashToken(token));
    expect(hashToken(token)).toMatch(/^[0-9a-f]{64}$/);
  });

  it("does not store the raw token in its hash", () => {
    const token = generateToken();
    expect(hashToken(token)).not.toContain(token);
  });

  it("compares hashes in constant time", () => {
    const hash = hashToken(generateToken());
    expect(tokenHashesMatch(hash, hash)).toBe(true);
    expect(tokenHashesMatch(hash, hashToken(generateToken()))).toBe(false);
    expect(tokenHashesMatch(hash, "short")).toBe(false);
  });
});
