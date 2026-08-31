import { getDatabase } from "@belajargratis/database";
import type { AttendanceStatus } from "@belajargratis/database";

/**
 * Persistence for the platform-ecosystem features (announcements, discussion,
 * library, flashcards, attendance, feature flags, audit-log read). Narrow
 * select, scoped queries; ownership/membership authorization is decided in the
 * service. Reuses class/subject/topic entities so nothing stands alone.
 */

export { findClassById, listActiveMembers } from "../class/class.repository";

// --- Announcements ------------------------------------------------------

export async function createAnnouncement(input: {
  readonly authorId: string;
  readonly body: string;
  readonly classId: string | null;
  readonly pinned: boolean;
  readonly title: string;
}) {
  return getDatabase().announcement.create({
    data: {
      authorId: input.authorId,
      body: input.body,
      classId: input.classId,
      pinned: input.pinned,
      title: input.title,
    },
    select: { body: true, classId: true, createdAt: true, id: true, pinned: true, title: true },
  });
}

export async function listAnnouncements(classId: string) {
  return getDatabase().announcement.findMany({
    orderBy: [{ pinned: "desc" }, { createdAt: "desc" }],
    select: { body: true, classId: true, createdAt: true, id: true, pinned: true, title: true },
    take: 100,
    where: { classId },
  });
}

// --- Discussion ---------------------------------------------------------

export async function createThread(input: { readonly classId: string; readonly title: string }) {
  return getDatabase().discussionThread.create({
    data: { classId: input.classId, title: input.title },
    select: { classId: true, createdAt: true, id: true, title: true },
  });
}

export async function findThreadById(id: string) {
  return getDatabase().discussionThread.findUnique({
    select: { classId: true, id: true, title: true },
    where: { id },
  });
}

export async function createPost(input: {
  readonly authorId: string;
  readonly body: string;
  readonly threadId: string;
}) {
  return getDatabase().discussionPost.create({
    data: { authorId: input.authorId, body: input.body, threadId: input.threadId },
    select: { authorId: true, body: true, createdAt: true, id: true, threadId: true },
  });
}

export async function listThreads(classId: string) {
  return getDatabase().discussionThread.findMany({
    orderBy: { updatedAt: "desc" },
    select: { classId: true, createdAt: true, id: true, title: true },
    take: 100,
    where: { classId },
  });
}

export async function listPosts(threadId: string) {
  return getDatabase().discussionPost.findMany({
    orderBy: { createdAt: "asc" },
    select: { authorId: true, body: true, createdAt: true, id: true, threadId: true },
    take: 500,
    where: { threadId },
  });
}

// --- Library ------------------------------------------------------------

export async function createResource(input: {
  readonly authorId: string;
  readonly classId: string | null;
  readonly description: string | null;
  readonly subjectId: string | null;
  readonly title: string;
  readonly topicId: string | null;
  readonly url: string;
}) {
  return getDatabase().libraryResource.create({
    data: input,
    select: {
      classId: true,
      createdAt: true,
      description: true,
      id: true,
      subjectId: true,
      title: true,
      topicId: true,
      url: true,
    },
  });
}

export async function listResources(filter: {
  readonly classId?: string;
  readonly subjectId?: string;
  readonly topicId?: string;
}) {
  return getDatabase().libraryResource.findMany({
    orderBy: { createdAt: "desc" },
    select: {
      classId: true,
      createdAt: true,
      description: true,
      id: true,
      subjectId: true,
      title: true,
      topicId: true,
      url: true,
    },
    take: 200,
    where: {
      ...(filter.classId ? { classId: filter.classId } : {}),
      ...(filter.subjectId ? { subjectId: filter.subjectId } : {}),
      ...(filter.topicId ? { topicId: filter.topicId } : {}),
    },
  });
}

// --- Flashcards ---------------------------------------------------------

export async function createDeck(input: {
  readonly description: string | null;
  readonly ownerId: string;
  readonly subjectId: string | null;
  readonly title: string;
  readonly topicId: string | null;
}) {
  return getDatabase().flashcardDeck.create({
    data: input,
    select: {
      description: true,
      id: true,
      ownerId: true,
      subjectId: true,
      title: true,
      topicId: true,
    },
  });
}

export async function findDeckById(id: string) {
  return getDatabase().flashcardDeck.findUnique({
    select: { id: true, ownerId: true, title: true },
    where: { id },
  });
}

export async function addCards(
  deckId: string,
  cards: readonly { readonly back: string; readonly front: string; readonly position: number }[],
) {
  await getDatabase().flashcard.createMany({
    data: cards.map((card) => ({
      back: card.back,
      deckId,
      front: card.front,
      position: card.position,
    })),
  });
}

export async function listDecksForOwner(ownerId: string) {
  return getDatabase().flashcardDeck.findMany({
    orderBy: { updatedAt: "desc" },
    select: {
      description: true,
      id: true,
      ownerId: true,
      subjectId: true,
      title: true,
      topicId: true,
    },
    where: { ownerId },
  });
}

export async function listCards(deckId: string) {
  return getDatabase().flashcard.findMany({
    orderBy: { position: "asc" },
    select: { back: true, front: true, id: true, position: true },
    where: { deckId },
  });
}

// --- Attendance ---------------------------------------------------------

export async function recordAttendance(input: {
  readonly classId: string;
  readonly date: Date;
  readonly entries: readonly { readonly status: AttendanceStatus; readonly studentId: string }[];
  readonly note: string | null;
}) {
  const database = getDatabase();
  return database.$transaction(async (tx) => {
    const session = await tx.attendanceSession.upsert({
      create: { classId: input.classId, date: input.date, note: input.note },
      select: { id: true },
      update: { note: input.note },
      where: { classId_date: { classId: input.classId, date: input.date } },
    });
    for (const entry of input.entries) {
      await tx.attendanceRecord.upsert({
        create: { sessionId: session.id, status: entry.status, studentId: entry.studentId },
        update: { status: entry.status },
        where: { sessionId_studentId: { sessionId: session.id, studentId: entry.studentId } },
      });
    }
    return session;
  });
}

export async function listAttendanceForStudent(studentId: string) {
  return getDatabase().attendanceRecord.findMany({
    orderBy: { session: { date: "desc" } },
    select: { session: { select: { classId: true, date: true } }, status: true },
    take: 200,
    where: { studentId },
  });
}

// --- Feature flags ------------------------------------------------------

export async function upsertFlag(input: {
  readonly description: string | null;
  readonly enabled: boolean;
  readonly key: string;
}) {
  return getDatabase().featureFlag.upsert({
    create: { description: input.description, enabled: input.enabled, key: input.key },
    select: { description: true, enabled: true, id: true, key: true },
    update: { description: input.description, enabled: input.enabled },
    where: { key: input.key },
  });
}

export async function listFlags() {
  return getDatabase().featureFlag.findMany({
    orderBy: { key: "asc" },
    select: { description: true, enabled: true, id: true, key: true },
  });
}

// --- Audit log (read surface for admin CMS) -----------------------------

export async function listAuditLogs(limit: number) {
  return getDatabase().auditLog.findMany({
    orderBy: { createdAt: "desc" },
    select: {
      action: true,
      actorId: true,
      createdAt: true,
      id: true,
      targetId: true,
      targetType: true,
    },
    take: limit,
  });
}

// --- Reports / CMS aggregates -------------------------------------------

export async function classReportCounts(classId: string) {
  const database = getDatabase();
  const [members, assignments, quizzes, lessons] = await Promise.all([
    database.classMembership.count({ where: { classId, status: "ACTIVE" } }),
    database.assignment.count({ where: { classId } }),
    database.quiz.count({ where: { classId } }),
    database.lesson.count({ where: { classId } }),
  ]);
  return { assignments, lessons, members, quizzes };
}
