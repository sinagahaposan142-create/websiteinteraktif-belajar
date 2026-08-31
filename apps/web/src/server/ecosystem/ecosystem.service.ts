import type { AttendanceStatus } from "@belajargratis/database";
import type { AuthenticatedUser } from "@belajargratis/shared-types";
import { AppError } from "@belajargratis/utils";

import { notifyMany } from "../notification";
import * as repository from "./ecosystem.repository";

/**
 * Service for the platform-ecosystem features. Every feature is INTEGRATED:
 * announcements notify class members, discussion replies notify the thread's
 * class, attendance is readable by the student (and their parent), the library
 * and flashcards reuse the subject/topic taxonomy, reports aggregate existing
 * data, and feature flags gate rollout. Ownership/membership is enforced here.
 */

function forbidden(message: string): AppError {
  return new AppError(message, { code: "FORBIDDEN", expose: true, statusCode: 403 });
}

function notFound(message: string): AppError {
  return new AppError(message, { code: "NOT_FOUND", expose: true, statusCode: 404 });
}

async function assertOwnsClass(classId: string, actor: AuthenticatedUser): Promise<void> {
  const record = await repository.findClassById(classId);
  if (!record) throw notFound("Class not found.");
  if (actor.role !== "ADMIN" && record.teacherId !== actor.id) {
    throw forbidden("You do not manage this class.");
  }
}

async function assertClassAccess(classId: string, actor: AuthenticatedUser): Promise<void> {
  const record = await repository.findClassById(classId);
  if (!record) throw notFound("Class not found.");
  if (actor.role === "ADMIN" || record.teacherId === actor.id) return;
  const members = await repository.listActiveMembers(classId);
  if (!members.some((member) => member.studentId === actor.id)) {
    throw forbidden("You are not a member of this class.");
  }
}

// --- Announcements (integrated: notifies class members) -----------------

export async function postAnnouncement(
  input: {
    readonly body: string;
    readonly classId: string;
    readonly pinned?: boolean;
    readonly title: string;
  },
  actor: AuthenticatedUser,
) {
  await assertOwnsClass(input.classId, actor);
  const record = await repository.createAnnouncement({
    authorId: actor.id,
    body: input.body,
    classId: input.classId,
    pinned: input.pinned ?? false,
    title: input.title,
  });

  try {
    const members = await repository.listActiveMembers(input.classId);
    await notifyMany(
      members.map((member) => member.studentId),
      {
        body: input.title,
        dedupeKey: `announcement:${record.id}`,
        linkUrl: "/dashboard",
        title: "New announcement",
        type: "ANNOUNCEMENT",
      },
    );
  } catch {
    // Non-critical fan-out.
  }

  return record;
}

export async function listClassAnnouncements(classId: string, actor: AuthenticatedUser) {
  await assertClassAccess(classId, actor);
  return repository.listAnnouncements(classId);
}

// --- Discussion (integrated: reply notifies class members) --------------

export async function startThread(
  input: { readonly classId: string; readonly title: string },
  actor: AuthenticatedUser,
) {
  await assertClassAccess(input.classId, actor);
  return repository.createThread(input);
}

export async function replyToThread(threadId: string, body: string, actor: AuthenticatedUser) {
  const thread = await repository.findThreadById(threadId);
  if (!thread) throw notFound("Discussion thread not found.");
  await assertClassAccess(thread.classId, actor);
  const post = await repository.createPost({ authorId: actor.id, body, threadId });

  try {
    const members = await repository.listActiveMembers(thread.classId);
    await notifyMany(
      members.map((member) => member.studentId).filter((id) => id !== actor.id),
      {
        body: `New reply in "${thread.title}"`,
        dedupeKey: `discussion-post:${post.id}`,
        linkUrl: "/dashboard",
        title: "New discussion reply",
        type: "DISCUSSION_REPLY",
      },
    );
  } catch {
    // Non-critical fan-out.
  }

  return post;
}

export async function listClassThreads(classId: string, actor: AuthenticatedUser) {
  await assertClassAccess(classId, actor);
  return repository.listThreads(classId);
}

export async function listThreadPosts(threadId: string, actor: AuthenticatedUser) {
  const thread = await repository.findThreadById(threadId);
  if (!thread) throw notFound("Discussion thread not found.");
  await assertClassAccess(thread.classId, actor);
  return repository.listPosts(threadId);
}

// --- Library (reuses subject/topic taxonomy) ----------------------------

export async function addLibraryResource(
  input: {
    readonly classId?: string;
    readonly description?: string;
    readonly subjectId?: string;
    readonly title: string;
    readonly topicId?: string;
    readonly url: string;
  },
  actor: AuthenticatedUser,
) {
  if (input.classId) await assertOwnsClass(input.classId, actor);
  return repository.createResource({
    authorId: actor.id,
    classId: input.classId ?? null,
    description: input.description ?? null,
    subjectId: input.subjectId ?? null,
    title: input.title,
    topicId: input.topicId ?? null,
    url: input.url,
  });
}

export async function listLibrary(
  filter: { readonly classId?: string; readonly subjectId?: string; readonly topicId?: string },
  actor: AuthenticatedUser,
) {
  if (filter.classId) await assertClassAccess(filter.classId, actor);
  return repository.listResources(filter);
}

// --- Flashcards + Practice mode -----------------------------------------

export async function createFlashcardDeck(
  input: {
    readonly cards: readonly { readonly back: string; readonly front: string }[];
    readonly description?: string;
    readonly subjectId?: string;
    readonly title: string;
    readonly topicId?: string;
  },
  actor: AuthenticatedUser,
) {
  const deck = await repository.createDeck({
    description: input.description ?? null,
    ownerId: actor.id,
    subjectId: input.subjectId ?? null,
    title: input.title,
    topicId: input.topicId ?? null,
  });
  if (input.cards.length > 0) {
    await repository.addCards(
      deck.id,
      input.cards.map((card, index) => ({ back: card.back, front: card.front, position: index })),
    );
  }
  return deck;
}

export async function listMyDecks(actor: AuthenticatedUser) {
  return repository.listDecksForOwner(actor.id);
}

/**
 * Practice mode: returns a deck's cards for self-study. Only the deck owner may
 * practice their deck (decks are personal study material).
 */
export async function practiceDeck(deckId: string, actor: AuthenticatedUser) {
  const deck = await repository.findDeckById(deckId);
  if (!deck) throw notFound("Deck not found.");
  if (deck.ownerId !== actor.id && actor.role !== "ADMIN") {
    throw forbidden("You can only practice your own decks.");
  }
  return { cards: await repository.listCards(deckId), deckId, title: deck.title };
}

// --- Attendance (integrated: readable by student + parent dashboard) ----

export async function recordClassAttendance(
  input: {
    readonly classId: string;
    readonly date: Date;
    readonly entries: readonly { readonly status: AttendanceStatus; readonly studentId: string }[];
    readonly note?: string;
  },
  actor: AuthenticatedUser,
) {
  await assertOwnsClass(input.classId, actor);
  await repository.recordAttendance({
    classId: input.classId,
    date: input.date,
    entries: input.entries,
    note: input.note ?? null,
  });
  return { classId: input.classId, date: input.date.toISOString(), recorded: input.entries.length };
}

export interface AttendanceSummaryDto {
  readonly present: number;
  readonly absent: number;
  readonly late: number;
  readonly excused: number;
  readonly total: number;
  readonly rate: number;
}

/**
 * Attendance summary for a student. A student sees their own; a teacher/admin
 * may pass a studentId (the parent dashboard reads this via the analytics/parent
 * authorization already established). Callers pass the resolved studentId.
 */
export async function getAttendanceSummary(studentId: string): Promise<AttendanceSummaryDto> {
  const records = await repository.listAttendanceForStudent(studentId);
  const counts = { absent: 0, excused: 0, late: 0, present: 0 };
  for (const record of records) {
    if (record.status === "PRESENT") counts.present += 1;
    else if (record.status === "ABSENT") counts.absent += 1;
    else if (record.status === "LATE") counts.late += 1;
    else counts.excused += 1;
  }
  const total = records.length;
  const attended = counts.present + counts.late;
  return {
    ...counts,
    rate: total > 0 ? Math.round((attended / total) * 1000) / 10 : 0,
    total,
  };
}

// --- Feature flags (admin) ----------------------------------------------

export async function setFeatureFlag(
  input: { readonly description?: string; readonly enabled: boolean; readonly key: string },
  actor: AuthenticatedUser,
) {
  if (actor.role !== "ADMIN") throw forbidden("Administrator access is required.");
  return repository.upsertFlag({
    description: input.description ?? null,
    enabled: input.enabled,
    key: input.key,
  });
}

export async function listFeatureFlags() {
  return repository.listFlags();
}

// --- Audit logs + reports (admin CMS) -----------------------------------

export async function listAuditLog(actor: AuthenticatedUser, limit = 100) {
  if (actor.role !== "ADMIN") throw forbidden("Administrator access is required.");
  const records = await repository.listAuditLogs(Math.min(500, Math.max(1, limit)));
  return records.map((record) => ({
    action: record.action,
    actorId: record.actorId,
    createdAt: record.createdAt.toISOString(),
    id: record.id,
    targetId: record.targetId,
    targetType: record.targetType,
  }));
}

export async function getClassReport(classId: string, actor: AuthenticatedUser) {
  await assertOwnsClass(classId, actor);
  const counts = await repository.classReportCounts(classId);
  return { classId, ...counts };
}
