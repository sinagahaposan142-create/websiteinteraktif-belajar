import { describe, expect, it } from "vitest";

import {
  confirmPasswordResetSchema,
  loginSchema,
  registerSchema,
  requestPasswordResetSchema,
} from "./auth";

describe("registerSchema", () => {
  it("accepts a valid registration and normalizes the email", () => {
    const result = registerSchema.parse({
      displayName: "  Guru Budi  ",
      email: "  Guru@Sekolah.ID ",
      password: "SuperSecret12",
      role: "TEACHER",
    });
    expect(result.email).toBe("guru@sekolah.id");
    expect(result.displayName).toBe("Guru Budi");
    expect(result.role).toBe("TEACHER");
  });

  it("defaults role to STUDENT", () => {
    const result = registerSchema.parse({
      displayName: "Siswa",
      email: "siswa@sekolah.id",
      password: "SuperSecret12",
    });
    expect(result.role).toBe("STUDENT");
  });

  it("rejects ADMIN self-registration", () => {
    expect(
      registerSchema.safeParse({
        displayName: "Root",
        email: "root@sekolah.id",
        password: "SuperSecret12",
        role: "ADMIN",
      }).success,
    ).toBe(false);
  });

  it("enforces the password policy", () => {
    for (const password of ["short1A", "alllowercase12", "ALLUPPERCASE12", "NoDigitsHere"]) {
      expect(
        registerSchema.safeParse({
          displayName: "User",
          email: "user@sekolah.id",
          password,
        }).success,
      ).toBe(false);
    }
  });
});

describe("loginSchema", () => {
  it("requires a password but does not enforce the creation policy", () => {
    expect(
      loginSchema.safeParse({ email: "user@sekolah.id", password: "legacy" }).success,
    ).toBe(true);
    expect(loginSchema.safeParse({ email: "user@sekolah.id", password: "" }).success).toBe(false);
  });
});

describe("password reset schemas", () => {
  it("validates a reset request email", () => {
    expect(requestPasswordResetSchema.safeParse({ email: "user@sekolah.id" }).success).toBe(true);
    expect(requestPasswordResetSchema.safeParse({ email: "nope" }).success).toBe(false);
  });

  it("requires a token and a policy-compliant new password", () => {
    expect(
      confirmPasswordResetSchema.safeParse({ password: "SuperSecret12", token: "abc" }).success,
    ).toBe(true);
    expect(
      confirmPasswordResetSchema.safeParse({ password: "weak", token: "abc" }).success,
    ).toBe(false);
    expect(
      confirmPasswordResetSchema.safeParse({ password: "SuperSecret12", token: "" }).success,
    ).toBe(false);
  });
});
