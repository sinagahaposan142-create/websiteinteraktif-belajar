import { hashPassword } from "@belajargratis/auth";
import { beforeEach, describe, expect, it, vi } from "vitest";

import * as repository from "./auth.repository";
import {
  confirmPasswordReset,
  loginUser,
  registerUser,
  requestPasswordReset,
  resolveSession,
} from "./auth.service";

vi.mock("@belajargratis/config", () => ({
  getServerEnv: () => ({
    NODE_ENV: "test",
    PASSWORD_RESET_TTL_MINUTES: 60,
    SESSION_IDLE_REFRESH_HOURS: 24,
    SESSION_TTL_HOURS: 168,
  }),
}));

vi.mock("./auth.repository", () => ({
  createPasswordResetToken: vi.fn(),
  createSession: vi.fn(),
  createUser: vi.fn(),
  deleteSessionByTokenHash: vi.fn(),
  deleteSessionsForUser: vi.fn(),
  findPasswordResetToken: vi.fn(),
  findSessionByTokenHash: vi.fn(),
  findUserByEmail: vi.fn(),
  findUserById: vi.fn(),
  markPasswordResetTokenUsed: vi.fn(),
  recordAuditLog: vi.fn(),
  touchSession: vi.fn(),
  updateUserPassword: vi.fn(),
}));

const mocked = vi.mocked(repository);
const context = { ipAddress: "127.0.0.1", userAgent: "vitest" };

function buildUser(overrides: Partial<Awaited<ReturnType<typeof repository.findUserByEmail>>> = {}) {
  return {
    createdAt: new Date("2026-01-01T00:00:00.000Z"),
    displayName: "Guru Budi",
    email: "guru@sekolah.id",
    id: "user-1",
    passwordHash: "placeholder",
    role: "TEACHER",
    status: "ACTIVE",
    updatedAt: new Date("2026-01-01T00:00:00.000Z"),
    ...overrides,
  } as NonNullable<Awaited<ReturnType<typeof repository.findUserByEmail>>>;
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe("registerUser", () => {
  it("hashes the password, persists the user, and issues a session", async () => {
    mocked.findUserByEmail.mockResolvedValue(null);
    mocked.createUser.mockImplementation(async (input) =>
      buildUser({ displayName: input.displayName, email: input.email, role: input.role }),
    );

    const result = await registerUser(
      { displayName: "Guru Budi", email: "guru@sekolah.id", password: "SuperSecret12", role: "TEACHER" },
      context,
    );

    const created = mocked.createUser.mock.calls[0]?.[0];
    expect(created?.passwordHash).toMatch(/^\$argon2id\$/);
    expect(created?.passwordHash).not.toContain("SuperSecret12");
    expect(mocked.createSession).toHaveBeenCalledOnce();
    expect(result.token).toBeTypeOf("string");
    expect(result.auth.user.email).toBe("guru@sekolah.id");
    expect(mocked.recordAuditLog).toHaveBeenCalledWith(
      expect.objectContaining({ action: "auth.register" }),
    );
  });

  it("rejects a duplicate email with a 409", async () => {
    mocked.findUserByEmail.mockResolvedValue(buildUser());
    await expect(
      registerUser(
        { displayName: "Guru Budi", email: "guru@sekolah.id", password: "SuperSecret12", role: "TEACHER" },
        context,
      ),
    ).rejects.toMatchObject({ code: "CONFLICT", statusCode: 409 });
    expect(mocked.createUser).not.toHaveBeenCalled();
  });
});

describe("loginUser", () => {
  it("issues a session for valid credentials", async () => {
    const passwordHash = await hashPassword("SuperSecret12");
    mocked.findUserByEmail.mockResolvedValue(buildUser({ passwordHash }));

    const result = await loginUser(
      { email: "guru@sekolah.id", password: "SuperSecret12" },
      context,
    );

    expect(result.auth.user.id).toBe("user-1");
    expect(mocked.createSession).toHaveBeenCalledOnce();
    expect(mocked.recordAuditLog).toHaveBeenCalledWith(
      expect.objectContaining({ action: "auth.login" }),
    );
  });

  it("rejects an unknown email with a generic 401 (no enumeration)", async () => {
    mocked.findUserByEmail.mockResolvedValue(null);
    await expect(
      loginUser({ email: "ghost@sekolah.id", password: "SuperSecret12" }, context),
    ).rejects.toMatchObject({ code: "UNAUTHORIZED", message: "Invalid email or password." });
    expect(mocked.createSession).not.toHaveBeenCalled();
  });

  it("rejects a wrong password with the same generic 401", async () => {
    const passwordHash = await hashPassword("SuperSecret12");
    mocked.findUserByEmail.mockResolvedValue(buildUser({ passwordHash }));
    await expect(
      loginUser({ email: "guru@sekolah.id", password: "WrongPass99" }, context),
    ).rejects.toMatchObject({ code: "UNAUTHORIZED", message: "Invalid email or password." });
  });

  it("refuses a suspended account with a 403", async () => {
    const passwordHash = await hashPassword("SuperSecret12");
    mocked.findUserByEmail.mockResolvedValue(buildUser({ passwordHash, status: "SUSPENDED" }));
    await expect(
      loginUser({ email: "guru@sekolah.id", password: "SuperSecret12" }, context),
    ).rejects.toMatchObject({ code: "FORBIDDEN", statusCode: 403 });
  });
});

describe("resolveSession", () => {
  it("returns null and deletes an expired session", async () => {
    mocked.findSessionByTokenHash.mockResolvedValue({
      session: {
        createdAt: new Date(0),
        expiresAt: new Date("2020-01-01T00:00:00.000Z"),
        id: "session-1",
        ipAddress: null,
        lastUsedAt: new Date(0),
        tokenHash: "hash",
        userAgent: null,
        userId: "user-1",
      },
      user: buildUser(),
    });

    expect(await resolveSession("raw-token")).toBeNull();
    expect(mocked.deleteSessionByTokenHash).toHaveBeenCalledOnce();
  });

  it("returns the authenticated user for a live session", async () => {
    mocked.findSessionByTokenHash.mockResolvedValue({
      session: {
        createdAt: new Date(),
        expiresAt: new Date(Date.now() + 60_000),
        id: "session-1",
        ipAddress: null,
        lastUsedAt: new Date(),
        tokenHash: "hash",
        userAgent: null,
        userId: "user-1",
      },
      user: buildUser(),
    });

    const session = await resolveSession("raw-token");
    expect(session?.user.id).toBe("user-1");
    expect(mocked.deleteSessionByTokenHash).not.toHaveBeenCalled();
  });

  it("returns null for an unknown token", async () => {
    mocked.findSessionByTokenHash.mockResolvedValue(null);
    expect(await resolveSession("raw-token")).toBeNull();
  });
});

describe("password reset", () => {
  it("does not reveal whether an email exists", async () => {
    mocked.findUserByEmail.mockResolvedValue(null);
    const result = await requestPasswordReset({ email: "ghost@sekolah.id" }, context);
    expect(result).toEqual({});
    expect(mocked.createPasswordResetToken).not.toHaveBeenCalled();
  });

  it("issues a reset token for an existing active user", async () => {
    mocked.findUserByEmail.mockResolvedValue(buildUser());
    const result = await requestPasswordReset({ email: "guru@sekolah.id" }, context);
    expect(mocked.createPasswordResetToken).toHaveBeenCalledOnce();
    expect(result.devToken).toBeTypeOf("string");
  });

  it("confirms a reset, rehashes the password, and revokes all sessions", async () => {
    mocked.findPasswordResetToken.mockResolvedValue({
      createdAt: new Date(),
      expiresAt: new Date(Date.now() + 60_000),
      id: "reset-1",
      tokenHash: "hash",
      usedAt: null,
      userId: "user-1",
    });

    await confirmPasswordReset({ password: "BrandNewPass12", token: "raw" }, context);

    const [, newHash] = mocked.updateUserPassword.mock.calls[0] ?? [];
    expect(newHash).toMatch(/^\$argon2id\$/);
    expect(mocked.markPasswordResetTokenUsed).toHaveBeenCalledOnce();
    expect(mocked.deleteSessionsForUser).toHaveBeenCalledWith("user-1");
  });

  it("rejects an already-used or expired reset token", async () => {
    mocked.findPasswordResetToken.mockResolvedValue({
      createdAt: new Date(),
      expiresAt: new Date(Date.now() + 60_000),
      id: "reset-1",
      tokenHash: "hash",
      usedAt: new Date(),
      userId: "user-1",
    });
    await expect(
      confirmPasswordReset({ password: "BrandNewPass12", token: "raw" }, context),
    ).rejects.toMatchObject({ code: "UNAUTHORIZED" });
    expect(mocked.updateUserPassword).not.toHaveBeenCalled();
  });
});
