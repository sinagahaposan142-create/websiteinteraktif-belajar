import { getServerEnv } from "@belajargratis/config";
import {
  computeResetExpiry,
  computeSessionExpiry,
  generateToken,
  hashPassword,
  hashToken,
  isExpired,
  sessionNeedsRefresh,
  verifyPassword,
} from "@belajargratis/auth";
import type { AuthenticatedUser, AuthSession, Role } from "@belajargratis/shared-types";
import type { User } from "@belajargratis/database";
import { AppError } from "@belajargratis/utils";
import type {
  ConfirmPasswordResetInput,
  LoginInput,
  RegisterInput,
  RequestPasswordResetInput,
} from "@belajargratis/validation";

import type { RequestContext } from "./request-context";
import * as repository from "./auth.repository";

export interface EstablishedSession {
  readonly auth: AuthSession;
  /** Raw session token to be written into the client's httpOnly cookie. */
  readonly token: string;
}

export interface RequestPasswordResetResult {
  /**
   * Present only in non-production environments to support local testing.
   * The token is never persisted in plaintext and never returned in production.
   */
  readonly devToken?: string;
}

function toAuthenticatedUser(user: User): AuthenticatedUser {
  return {
    displayName: user.displayName,
    email: user.email,
    id: user.id,
    role: user.role,
    status: user.status,
  };
}

function unauthorizedCredentials(): AppError {
  return new AppError("Invalid email or password.", {
    code: "UNAUTHORIZED",
    expose: true,
    statusCode: 401,
  });
}

async function issueSession(user: User, context: RequestContext): Promise<EstablishedSession> {
  const env = getServerEnv();
  const token = generateToken();
  const expiresAt = computeSessionExpiry(env.SESSION_TTL_HOURS);

  await repository.createSession({
    expiresAt,
    ipAddress: context.ipAddress,
    tokenHash: hashToken(token),
    userAgent: context.userAgent,
    userId: user.id,
  });

  return {
    auth: {
      session: { expiresAt: expiresAt.toISOString() },
      user: toAuthenticatedUser(user),
    },
    token,
  };
}

export async function registerUser(
  input: RegisterInput,
  context: RequestContext,
): Promise<EstablishedSession> {
  const existing = await repository.findUserByEmail(input.email);
  if (existing) {
    // Do not reveal which specific field collided beyond the email uniqueness.
    throw new AppError("An account with this email already exists.", {
      code: "CONFLICT",
      expose: true,
      statusCode: 409,
    });
  }

  const passwordHash = await hashPassword(input.password);
  const user = await repository.createUser({
    displayName: input.displayName,
    email: input.email,
    passwordHash,
    role: input.role satisfies Role,
  });

  await repository.recordAuditLog({
    action: "auth.register",
    actorId: user.id,
    ipAddress: context.ipAddress,
    targetId: user.id,
    targetType: "user",
    userAgent: context.userAgent,
  });

  return issueSession(user, context);
}

export async function loginUser(
  input: LoginInput,
  context: RequestContext,
): Promise<EstablishedSession> {
  const user = await repository.findUserByEmail(input.email);

  // Always run a verification to keep timing uniform whether or not the user
  // exists, mitigating user-enumeration via response timing.
  const passwordMatches = user
    ? await verifyPassword(user.passwordHash, input.password)
    : await verifyPassword(
        "$argon2id$v=19$m=19456,t=2,p=1$c29tZXNhbHRzb21lc2FsdA$0000000000000000000000000000000000000000000",
        input.password,
      );

  if (!user || !passwordMatches) {
    await repository.recordAuditLog({
      action: "auth.login.failed",
      ipAddress: context.ipAddress,
      metadata: { email: input.email },
      userAgent: context.userAgent,
    });
    throw unauthorizedCredentials();
  }

  if (user.status !== "ACTIVE") {
    await repository.recordAuditLog({
      action: "auth.login.suspended",
      actorId: user.id,
      ipAddress: context.ipAddress,
      userAgent: context.userAgent,
    });
    throw new AppError("This account is not permitted to sign in.", {
      code: "FORBIDDEN",
      expose: true,
      statusCode: 403,
    });
  }

  await repository.recordAuditLog({
    action: "auth.login",
    actorId: user.id,
    ipAddress: context.ipAddress,
    userAgent: context.userAgent,
  });

  return issueSession(user, context);
}

/**
 * Resolves and (if needed) refreshes the session identified by a raw token.
 * Returns null for missing, unknown, or expired sessions; expired sessions are
 * proactively deleted. Applies sliding-window refresh for active sessions.
 */
export async function resolveSession(token: string): Promise<AuthSession | null> {
  const tokenHash = hashToken(token);
  const record = await repository.findSessionByTokenHash(tokenHash);

  if (!record) {
    return null;
  }

  if (isExpired(record.session.expiresAt)) {
    await repository.deleteSessionByTokenHash(tokenHash);
    return null;
  }

  if (record.user.status !== "ACTIVE") {
    return null;
  }

  const env = getServerEnv();
  let expiresAt = record.session.expiresAt;

  if (sessionNeedsRefresh(record.session.lastUsedAt, env.SESSION_IDLE_REFRESH_HOURS)) {
    const now = new Date();
    expiresAt = computeSessionExpiry(env.SESSION_TTL_HOURS, now);
    await repository.touchSession(record.session.id, expiresAt, now);
  }

  return {
    session: { expiresAt: expiresAt.toISOString() },
    user: toAuthenticatedUser(record.user),
  };
}

export async function logoutSession(token: string, context: RequestContext): Promise<void> {
  const tokenHash = hashToken(token);
  const record = await repository.findSessionByTokenHash(tokenHash);
  await repository.deleteSessionByTokenHash(tokenHash);

  if (record) {
    await repository.recordAuditLog({
      action: "auth.logout",
      actorId: record.user.id,
      ipAddress: context.ipAddress,
      userAgent: context.userAgent,
    });
  }
}

/**
 * Begins a password reset. Always resolves successfully regardless of whether
 * the email exists, so the endpoint cannot be used to enumerate accounts.
 */
export async function requestPasswordReset(
  input: RequestPasswordResetInput,
  context: RequestContext,
): Promise<RequestPasswordResetResult> {
  const env = getServerEnv();
  const user = await repository.findUserByEmail(input.email);

  if (!user || user.status !== "ACTIVE") {
    return {};
  }

  const token = generateToken();
  const expiresAt = computeResetExpiry(env.PASSWORD_RESET_TTL_MINUTES);
  await repository.createPasswordResetToken(user.id, hashToken(token), expiresAt);

  await repository.recordAuditLog({
    action: "auth.password_reset.requested",
    actorId: user.id,
    ipAddress: context.ipAddress,
    userAgent: context.userAgent,
  });

  // Delivery (email) is out of scope for Phase 3. In non-production the token
  // is surfaced to enable end-to-end testing; production returns nothing.
  return env.NODE_ENV === "production" ? {} : { devToken: token };
}

export async function confirmPasswordReset(
  input: ConfirmPasswordResetInput,
  context: RequestContext,
): Promise<void> {
  const invalidToken = new AppError("This reset link is invalid or has expired.", {
    code: "UNAUTHORIZED",
    expose: true,
    statusCode: 401,
  });

  const record = await repository.findPasswordResetToken(hashToken(input.token));
  if (!record || record.usedAt !== null || isExpired(record.expiresAt)) {
    throw invalidToken;
  }

  const passwordHash = await hashPassword(input.password);
  await repository.updateUserPassword(record.userId, passwordHash);
  await repository.markPasswordResetTokenUsed(record.id, new Date());
  // Invalidate all existing sessions so a compromised session cannot survive a
  // password reset.
  await repository.deleteSessionsForUser(record.userId);

  await repository.recordAuditLog({
    action: "auth.password_reset.completed",
    actorId: record.userId,
    ipAddress: context.ipAddress,
    userAgent: context.userAgent,
  });
}
