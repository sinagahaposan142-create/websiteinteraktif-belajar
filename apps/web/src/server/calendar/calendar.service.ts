import type { CalendarEventType } from "@belajargratis/database";
import type { AuthenticatedUser } from "@belajargratis/shared-types";

import * as repository from "./calendar.repository";

/**
 * Calendar service. Other domains call {@link syncSourcedEvent} so their
 * time-bound artifacts (assignment due dates, quiz windows) appear on the
 * calendar automatically and stay in sync — an assignment shows up in the
 * calendar without the calendar knowing anything about assignments.
 */

export interface CalendarEventDto {
  readonly classId: string | null;
  readonly endAt: string | null;
  readonly id: string;
  readonly startAt: string;
  readonly title: string;
  readonly type: string;
}

function toDto(record: repository.CalendarEventRecord): CalendarEventDto {
  return {
    classId: record.classId,
    endAt: record.endAt ? record.endAt.toISOString() : null,
    id: record.id,
    startAt: record.startAt.toISOString(),
    title: record.title,
    type: record.type,
  };
}

export interface SyncSourcedEventInput {
  readonly classId: string | null;
  readonly endAt?: Date | null;
  readonly sourceId: string;
  readonly sourceType: string;
  readonly startAt: Date;
  readonly title: string;
  readonly type: CalendarEventType;
}

/** Idempotently mirrors a time-bound domain artifact onto the calendar. */
export async function syncSourcedEvent(input: SyncSourcedEventInput): Promise<void> {
  await repository.upsertSourcedEvent({
    classId: input.classId,
    endAt: input.endAt ?? null,
    sourceId: input.sourceId,
    sourceType: input.sourceType,
    startAt: input.startAt,
    title: input.title,
    type: input.type,
  });
}

/**
 * Lists calendar events visible to the actor over a window. Teachers see their
 * owned classes; students see classes they are active members of; platform-wide
 * (classId null) events are visible to everyone.
 */
export async function listMyCalendar(
  actor: AuthenticatedUser,
  from: Date,
  to: Date,
  classIds: readonly string[],
): Promise<CalendarEventDto[]> {
  const records = await repository.listEvents(classIds, from, to);
  return records.map(toDto);
}
