import { getDatabase } from "@belajargratis/database";

/**
 * Persistence layer for analytics. Every read is scoped and uses narrow select
 * plus indexed filters (see the Phase 9 indexes on quiz_attempts, submissions,
 * and lesson_progress). Ownership/membership authorization is decided in the
 * service; this layer only fetches the rows a decision needs.
 */

export { findClassById, listActiveMembers } from "../class/class.repository";

const GRADED_ATTEMPT = "SUBMITTED" as const;

export interface AttemptRow {
  readonly maxScore: number | null;
  readonly quizId: string;
  readonly score: number | null;
  readonly startedAt: Date;
  readonly studentId: string;
  readonly submittedAt: Date | null;
}

export interface AnswerRow {
  readonly isCorrect: boolean | null;
  readonly prompt: string;
  readonly quizQuestionId: string;
  readonly scored: boolean;
  readonly topicId: string | null;
  readonly topicName: string | null;
}

/** Ids of the classes a teacher owns (for scoping all teacher analytics). */
export async function listTeacherClassIds(teacherId: string): Promise<string[]> {
  const rows = await getDatabase().class.findMany({
    select: { id: true },
    where: { teacherId },
  });
  return rows.map((row) => row.id);
}

/** Active student ids in a class. */
export async function listActiveStudentIds(classId: string): Promise<string[]> {
  const rows = await getDatabase().classMembership.findMany({
    select: { studentId: true },
    where: { classId, status: "ACTIVE" },
  });
  return rows.map((row) => row.studentId);
}

/** Graded attempts for a set of quizzes (a class's quizzes), narrow select. */
export async function listGradedAttemptsForQuizzes(
  quizIds: readonly string[],
): Promise<AttemptRow[]> {
  if (quizIds.length === 0) {
    return [];
  }
  return getDatabase().quizAttempt.findMany({
    orderBy: { submittedAt: "asc" },
    select: {
      maxScore: true,
      quizId: true,
      score: true,
      startedAt: true,
      studentId: true,
      submittedAt: true,
    },
    where: { quizId: { in: [...quizIds] }, status: GRADED_ATTEMPT },
  });
}

/** Graded attempts for a single student, chronological. */
export async function listGradedAttemptsForStudent(studentId: string): Promise<AttemptRow[]> {
  return getDatabase().quizAttempt.findMany({
    orderBy: { submittedAt: "asc" },
    select: {
      maxScore: true,
      quizId: true,
      score: true,
      startedAt: true,
      studentId: true,
      submittedAt: true,
    },
    where: { status: GRADED_ATTEMPT, studentId },
  });
}

/** Quiz ids belonging to a set of classes. */
export async function listQuizIdsForClasses(classIds: readonly string[]): Promise<string[]> {
  if (classIds.length === 0) {
    return [];
  }
  const rows = await getDatabase().quiz.findMany({
    select: { id: true },
    where: { classId: { in: [...classIds] } },
  });
  return rows.map((row) => row.id);
}

/**
 * Per-answer outcomes for a set of quizzes joined to their question prompt and
 * (via the source bank question) topic, for question/topic accuracy.
 */
export async function listAnswerOutcomesForQuizzes(
  quizIds: readonly string[],
): Promise<AnswerRow[]> {
  if (quizIds.length === 0) {
    return [];
  }
  const rows = await getDatabase().quizAnswer.findMany({
    select: {
      isCorrect: true,
      quizQuestion: {
        select: {
          prompt: true,
          sourceBank: { select: { topic: { select: { id: true, name: true } } } },
        },
      },
      quizQuestionId: true,
      scored: true,
    },
    where: { attempt: { quiz: { id: { in: [...quizIds] } }, status: GRADED_ATTEMPT } },
  });
  return rows.map((row) => ({
    isCorrect: row.isCorrect,
    prompt: row.quizQuestion.prompt,
    quizQuestionId: row.quizQuestionId,
    scored: row.scored,
    topicId: row.quizQuestion.sourceBank?.topic?.id ?? null,
    topicName: row.quizQuestion.sourceBank?.topic?.name ?? null,
  }));
}

/** Per-answer outcomes for a single student (topic mastery, strengths). */
export async function listAnswerOutcomesForStudent(studentId: string): Promise<AnswerRow[]> {
  const rows = await getDatabase().quizAnswer.findMany({
    select: {
      isCorrect: true,
      quizQuestion: {
        select: {
          prompt: true,
          sourceBank: { select: { topic: { select: { id: true, name: true } } } },
        },
      },
      quizQuestionId: true,
      scored: true,
    },
    where: { attempt: { status: GRADED_ATTEMPT, studentId } },
  });
  return rows.map((row) => ({
    isCorrect: row.isCorrect,
    prompt: row.quizQuestion.prompt,
    quizQuestionId: row.quizQuestionId,
    scored: row.scored,
    topicId: row.quizQuestion.sourceBank?.topic?.id ?? null,
    topicName: row.quizQuestion.sourceBank?.topic?.name ?? null,
  }));
}

export interface CompletionCounts {
  readonly completed: number;
  readonly total: number;
}

/** Lesson-completion counts for a student (indexed by studentId, completed). */
export async function lessonCompletionForStudent(studentId: string): Promise<CompletionCounts> {
  const database = getDatabase();
  const [completed, total] = await Promise.all([
    database.lessonProgress.count({ where: { completed: true, studentId } }),
    database.lessonProgress.count({ where: { studentId } }),
  ]);
  return { completed, total };
}

/** Assignment-completion counts for a student across a set of classes. */
export async function assignmentCompletionForStudent(
  studentId: string,
  classIds: readonly string[],
): Promise<CompletionCounts> {
  const database = getDatabase();
  const publishedWhere = { classId: { in: [...classIds] }, status: "PUBLISHED" as const };
  const [total, completed] = await Promise.all([
    database.assignment.count({ where: publishedWhere }),
    database.submission.count({ where: { assignment: publishedWhere, studentId } }),
  ]);
  return { completed, total };
}

/** XP ledger points for a student, chronological (XP progress + activity). */
export interface LedgerPoint {
  readonly createdAt: Date;
  readonly xpDelta: number;
}

export async function listLedgerForStudent(studentId: string, since: Date): Promise<LedgerPoint[]> {
  return getDatabase().xpLedgerEntry.findMany({
    orderBy: { createdAt: "asc" },
    select: { createdAt: true, xpDelta: true },
    where: { createdAt: { gte: since }, userId: studentId },
  });
}

export async function displayNamesByIds(ids: readonly string[]): Promise<Map<string, string>> {
  if (ids.length === 0) {
    return new Map();
  }
  const users = await getDatabase().user.findMany({
    select: { displayName: true, id: true },
    where: { id: { in: [...ids] } },
  });
  return new Map(users.map((user) => [user.id, user.displayName]));
}

export interface ParentChildLinkRow {
  readonly childId: string;
}

/**
 * Children linked to a parent. NOTE: no ParentStudentLink model exists yet
 * (documented limitation), so this always returns an empty list — parent
 * analytics honestly reports "no linked children" rather than exposing another
 * student's data.
 */
export async function listChildrenForParent(parentId: string): Promise<ParentChildLinkRow[]> {
  // No ParentStudentLink model exists yet; there is deliberately nothing to
  // query. Referencing parentId keeps the signature honest for the future
  // linked-children implementation without tripping no-unused-vars.
  void parentId;
  return [];
}

// --- Admin aggregates ---------------------------------------------------

export interface AdminCounts {
  readonly activeSessions: number;
  readonly classes: number;
  readonly publishedQuizzes: number;
  readonly totalUsers: number;
}

export async function adminCounts(now: Date): Promise<AdminCounts> {
  const database = getDatabase();
  const [totalUsers, classes, publishedQuizzes, activeSessions] = await Promise.all([
    database.user.count(),
    database.class.count(),
    database.quiz.count({ where: { status: "PUBLISHED" } }),
    database.session.count({ where: { expiresAt: { gt: now }, user: { status: "ACTIVE" } } }),
  ]);
  return { activeSessions, classes, publishedQuizzes, totalUsers };
}

/** All graded attempts platform-wide within a window (admin performance trend). */
export async function listGradedAttemptsSince(since: Date): Promise<AttemptRow[]> {
  return getDatabase().quizAttempt.findMany({
    orderBy: { submittedAt: "asc" },
    select: {
      maxScore: true,
      quizId: true,
      score: true,
      startedAt: true,
      studentId: true,
      submittedAt: true,
    },
    where: { status: GRADED_ATTEMPT, submittedAt: { gte: since } },
  });
}

/** Platform activity: XP ledger entries within a window (admin engagement). */
export async function listPlatformActivitySince(since: Date): Promise<LedgerPoint[]> {
  return getDatabase().xpLedgerEntry.findMany({
    orderBy: { createdAt: "asc" },
    select: { createdAt: true, xpDelta: true },
    where: { createdAt: { gte: since } },
  });
}
