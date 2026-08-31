import { getDatabase, Prisma } from "@belajargratis/database";
import type { CalendarEventType } from "@belajargratis/database";

export { findClassById, findMembership } from "../class/class.repository";

export interface CalendarEventRecord {
  readonly classId: string | null;
  readonly endAt: Date | null;
  readonly id: string;
  readonly startAt: Date;
  readonly title: string;
  readonly type: CalendarEventType;
}

export interface UpsertEventInput {
  readonly classId?: string | null;
  readonly endAt?: Date | null;
  readonly sourceId: string;
  readonly sourceType: string;
  readonly startAt: Date;
  readonly title: string;
  readonly type: CalendarEventType;
}

const select = {
  classId: true,
  endAt: true,
  id: true,
  startAt: true,
  title: true,
  type: true,
} as const;

/**
 * Idempotently upserts an auto-generated event by its `(sourceType, sourceId)`
 * provenance, so re-running an integration hook (e.g. editing an assignment's
 * due date) updates the single event rather than duplicating it.
 */
export async function upsertSourcedEvent(input: UpsertEventInput): Promise<void> {
  const data = {
    classId: input.classId ?? null,
    endAt: input.endAt ?? null,
    startAt: input.startAt,
    title: input.title,
    type: input.type,
  };
  try {
    await getDatabase().calendarEvent.upsert({
      create: { ...data, sourceId: input.sourceId, sourceType: input.sourceType },
      update: data,
      where: { sourceType_sourceId: { sourceId: input.sourceId, sourceType: input.sourceType } },
    });
  } catch (error) {
    // A concurrent create can race; treat a unique violation as success.
    if (!(error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002")) {
      throw error;
    }
  }
}

export async function createCustomEvent(input: {
  readonly classId: string | null;
  readonly endAt: Date | null;
  readonly startAt: Date;
  readonly title: string;
}): Promise<CalendarEventRecord> {
  return getDatabase().calendarEvent.create({
    data: {
      classId: input.classId,
      endAt: input.endAt,
      startAt: input.startAt,
      title: input.title,
      type: "CUSTOM",
    },
    select,
  });
}

export async function listEvents(
  classIds: readonly string[],
  from: Date,
  to: Date,
): Promise<CalendarEventRecord[]> {
  return getDatabase().calendarEvent.findMany({
    orderBy: { startAt: "asc" },
    select,
    where: {
      startAt: { gte: from, lte: to },
      ...(classIds.length > 0
        ? { OR: [{ classId: { in: [...classIds] } }, { classId: null }] }
        : {}),
    },
  });
}
