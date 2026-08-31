import type { NotificationType } from "@belajargratis/database";
import type { AuthenticatedUser } from "@belajargratis/shared-types";

import * as repository from "./notification.repository";

/**
 * Notification service. This is the INTEGRATION HUB other domains call: the
 * assignment/quiz/gamification/discussion services emit notifications through
 * {@link notify} rather than each inventing their own delivery. Emission is
 * idempotent (dedupeKey) and best-effort at the call sites, so a notification
 * failure never breaks the originating action.
 */

export interface NotificationDto {
  readonly body: string | null;
  readonly createdAt: string;
  readonly id: string;
  readonly linkUrl: string | null;
  readonly read: boolean;
  readonly title: string;
  readonly type: string;
}

export interface NotificationListDto {
  readonly notifications: readonly NotificationDto[];
  readonly unreadCount: number;
}

function toDto(record: repository.NotificationRecord): NotificationDto {
  return {
    body: record.body,
    createdAt: record.createdAt.toISOString(),
    id: record.id,
    linkUrl: record.linkUrl,
    read: record.readAt !== null,
    title: record.title,
    type: record.type,
  };
}

export interface NotifyInput {
  readonly body?: string;
  readonly dedupeKey?: string;
  readonly linkUrl?: string;
  readonly title: string;
  readonly type: NotificationType;
  readonly userId: string;
}

/** Emits a single notification (idempotent by userId+dedupeKey). */
export async function notify(input: NotifyInput): Promise<void> {
  await repository.createNotification({
    body: input.body ?? null,
    dedupeKey: input.dedupeKey ?? null,
    linkUrl: input.linkUrl ?? null,
    title: input.title,
    type: input.type,
    userId: input.userId,
  });
}

/** Fans a notification out to many recipients (e.g. all students in a class). */
export async function notifyMany(
  userIds: readonly string[],
  input: Omit<NotifyInput, "userId">,
): Promise<void> {
  await Promise.all(userIds.map((userId) => notify({ ...input, userId })));
}

export async function listMyNotifications(
  actor: AuthenticatedUser,
  unreadOnly: boolean,
): Promise<NotificationListDto> {
  const [records, unreadCount] = await Promise.all([
    repository.listForUser(actor.id, unreadOnly),
    repository.countUnread(actor.id),
  ]);
  return { notifications: records.map(toDto), unreadCount };
}

export async function markNotificationRead(id: string, actor: AuthenticatedUser): Promise<void> {
  await repository.markRead(id, actor.id);
}

export async function markAllNotificationsRead(actor: AuthenticatedUser): Promise<number> {
  return repository.markAllRead(actor.id);
}
