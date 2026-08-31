import { getDatabase } from "@belajargratis/database";
import type { Prisma, Session, User } from "@belajargratis/database";
import type { Role, UserStatus } from "@belajargratis/shared-types";

/**
 * Thin persistence layer for authentication. All database access for the auth
 * domain flows through here so services stay free of Prisma specifics and can
 * be unit-tested against a small interface.
 */

export interface CreateUserInput {
  readonly email: string;
  readonly passwordHash: string;
  readonly displayName: string;
  readonly role: Role;
}

export interface CreateSessionInput {
  readonly userId: string;
  readonly tokenHash: string;
  readonly expiresAt: Date;
  readonly ipAddress?: string;
  readonly userAgent?: string;
}

export interface SessionWithUser {
  readonly session: Session;
  readonly user: User;
}

export interface AuditLogInput {
  readonly actorId?: string;
  readonly action: string;
  readonly targetType?: string;
  readonly targetId?: string;
  readonly ipAddress?: string;
  readonly userAgent?: string;
  readonly metadata?: Prisma.InputJsonValue;
}

export async function findUserByEmail(email: string): Promise<User | null> {
  return getDatabase().user.findUnique({ where: { email } });
}

export async function findUserById(id: string): Promise<User | null> {
  return getDatabase().user.findUnique({ where: { id } });
}

export async function createUser(input: CreateUserInput): Promise<User> {
  return getDatabase().user.create({
    data: {
      displayName: input.displayName,
      email: input.email,
      passwordHash: input.passwordHash,
      role: input.role,
    },
  });
}

export async function updateUserPassword(userId: string, passwordHash: string): Promise<void> {
  await getDatabase().user.update({
    data: { passwordHash },
    where: { id: userId },
  });
}

export async function setUserStatus(userId: string, status: UserStatus): Promise<User> {
  return getDatabase().user.update({
    data: { status },
    where: { id: userId },
  });
}

export async function createSession(input: CreateSessionInput): Promise<Session> {
  return getDatabase().session.create({
    data: {
      expiresAt: input.expiresAt,
      ipAddress: input.ipAddress,
      tokenHash: input.tokenHash,
      userAgent: input.userAgent,
      userId: input.userId,
    },
  });
}

export async function findSessionByTokenHash(tokenHash: string): Promise<SessionWithUser | null> {
  const session = await getDatabase().session.findUnique({
    include: { user: true },
    where: { tokenHash },
  });

  if (!session) {
    return null;
  }

  const { user, ...sessionOnly } = session;
  return { session: sessionOnly, user };
}

export async function touchSession(
  sessionId: string,
  expiresAt: Date,
  lastUsedAt: Date,
): Promise<void> {
  await getDatabase().session.update({
    data: { expiresAt, lastUsedAt },
    where: { id: sessionId },
  });
}

export async function deleteSessionByTokenHash(tokenHash: string): Promise<void> {
  await getDatabase().session.deleteMany({ where: { tokenHash } });
}

export async function deleteSessionsForUser(userId: string): Promise<void> {
  await getDatabase().session.deleteMany({ where: { userId } });
}

export async function createPasswordResetToken(
  userId: string,
  tokenHash: string,
  expiresAt: Date,
): Promise<void> {
  await getDatabase().passwordResetToken.create({
    data: { expiresAt, tokenHash, userId },
  });
}

export async function findPasswordResetToken(tokenHash: string) {
  return getDatabase().passwordResetToken.findUnique({ where: { tokenHash } });
}

export async function markPasswordResetTokenUsed(id: string, usedAt: Date): Promise<void> {
  await getDatabase().passwordResetToken.update({
    data: { usedAt },
    where: { id },
  });
}

export async function recordAuditLog(input: AuditLogInput): Promise<void> {
  await getDatabase().auditLog.create({
    data: {
      action: input.action,
      actorId: input.actorId,
      ipAddress: input.ipAddress,
      metadata: input.metadata,
      targetId: input.targetId,
      targetType: input.targetType,
      userAgent: input.userAgent,
    },
  });
}
