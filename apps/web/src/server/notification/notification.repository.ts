import { getDatabase, Prisma } from "@belajargratis/database";
import type { NotificationType } from "@belajargratis/database";

/**
 * Persistence for notifications. The `(userId, dedupeKey)` unique constraint is
 * what makes integration hooks idempotent: an event that fires more than once
 * (e.g. a deadline reminder recomputed) never produces duplicate notifications.
 */

export interface NotificationRecord {
  readonly body: string | null;
  readonly createdAt: Date;
  readonly id: string;
  readonly linkUrl: string | null;
  readonly readAt: Date | null;
  readonly title: string;
  readonly type: NotificationType;
  readonly userId: string;
}

export interface CreateNotificationInput {
  readonly body?: string | null;
  readonly dedupeKey?: string | null;
  readonly linkUrl?: string | null;
  readonly title: string;
  readonly type: NotificationType;
  readonly userId: string;
}

const select = {
  body: true,
  createdAt: true,
  id: true,
  linkUrl: true,
  readAt: true,
  title: true,
  type: true,
  userId: true,
} as const;

/**
 * Creates a notification, or returns null when a notification with the same
 * `(userId, dedupeKey)` already exists (idempotent). A null dedupeKey always
 * inserts (used for genuinely one-off notifications).
 */
export async function createNotification(
  input: CreateNotificationInput,
): Promise<NotificationRecord | null> {
  try {
    return await getDatabase().notification.create({
      data: {
        body: input.body ?? null,
        dedupeKey: input.dedupeKey ?? null,
        linkUrl: input.linkUrl ?? null,
        title: input.title,
        type: input.type,
        userId: input.userId,
      },
      select,
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return null;
    }
    throw error;
  }
}

export async function listForUser(
  userId: string,
  unreadOnly: boolean,
): Promise<NotificationRecord[]> {
  return getDatabase().notification.findMany({
    orderBy: { createdAt: "desc" },
    select,
    take: 100,
    where: { userId, ...(unreadOnly ? { readAt: null } : {}) },
  });
}

export async function countUnread(userId: string): Promise<number> {
  return getDatabase().notification.count({ where: { readAt: null, userId } });
}

/** Marks a single notification read, scoped to its owner. Returns rows updated. */
export async function markRead(id: string, userId: string): Promise<number> {
  const result = await getDatabase().notification.updateMany({
    data: { readAt: new Date() },
    where: { id, readAt: null, userId },
  });
  return result.count;
}

export async function markAllRead(userId: string): Promise<number> {
  const result = await getDatabase().notification.updateMany({
    data: { readAt: new Date() },
    where: { readAt: null, userId },
  });
  return result.count;
}
