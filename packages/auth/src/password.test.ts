import { describe, expect, it } from "vitest";

import { hashPassword, verifyPassword } from "./password";

describe("password hashing", () => {
  it("produces an argon2id hash distinct from the input", async () => {
    const hash = await hashPassword("CorrectHorse12");
    expect(hash).toMatch(/^\$argon2id\$/);
    expect(hash).not.toContain("CorrectHorse12");
  });

  it("verifies a correct password", async () => {
    const hash = await hashPassword("CorrectHorse12");
    expect(await verifyPassword(hash, "CorrectHorse12")).toBe(true);
  });

  it("rejects an incorrect password", async () => {
    const hash = await hashPassword("CorrectHorse12");
    expect(await verifyPassword(hash, "WrongHorse99")).toBe(false);
  });

  it("returns false for a malformed hash instead of throwing", async () => {
    expect(await verifyPassword("not-a-valid-hash", "whatever")).toBe(false);
  });

  it("salts hashes so equal passwords differ", async () => {
    const first = await hashPassword("CorrectHorse12");
    const second = await hashPassword("CorrectHorse12");
    expect(first).not.toEqual(second);
  });
});
