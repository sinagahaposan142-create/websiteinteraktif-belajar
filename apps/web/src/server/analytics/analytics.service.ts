import {
  accuracy,
  attemptResponseSeconds,
  attemptScorePercent,
  averageScorePercent,
  average,
  dailyTrend,
  difficultQuestions,
  percentage,
  round,
  strengths,
  studentImprovement,
  studentsNeedingAttention,
  topicMastery,
  weaknesses,
  type QuestionAccuracyInput,
  type TimeBucketInput,
  type TopicAccuracyInput,
} from "@belajargratis/analytics";
import type { AuthenticatedUser } from "@belajargratis/shared-types";
import { AppError } from "@belajargratis/utils";

import * as repository from "./analytics.repository";
import type { AnswerRow, AttemptRow } from "./analytics.repository";

/**
 * Analytics service. Authorization is enforced HERE, per role and per resource
 * ownership/membership, so student-level data never reaches a user without
 * permission:
 *   - TEACHER/ADMIN: only classes they own (teacher) or any (admin aggregate).
 *   - STUDENT: only their own data.
 *   - PARENT: only linked children (none yet — no ParentStudentLink model).
 * Metric math is delegated to the pure @belajargratis/analytics package.
 */

const DAY_MS = 86_400_000;

function forbidden(message: string): AppError {
  return new AppError(message, { code: "FORBIDDEN", expose: true, statusCode: 403 });
}

function notFound(message: string): AppError {
  return new AppError(message, { code: "NOT_FOUND", expose: true, statusCode: 404 });
}

function toMillis(date: Date | null): number | null {
  return date ? date.getTime() : null;
}

// --- shared shaping -----------------------------------------------------

function toGradedAttempts(rows: readonly AttemptRow[]) {
  return rows.map((row) => ({
    maxScore: row.maxScore,
    score: row.score,
    startedAt: row.startedAt.getTime(),
    studentId: row.studentId,
    submittedAt: toMillis(row.submittedAt),
  }));
}

function questionAccuracyInputs(answers: readonly AnswerRow[]): QuestionAccuracyInput[] {
  const byQuestion = new Map<string, { correct: number; label: string; total: number }>();
  for (const answer of answers) {
    if (!answer.scored) {
      continue;
    }
    const bucket = byQuestion.get(answer.quizQuestionId) ?? {
      correct: 0,
      label: answer.prompt,
      total: 0,
    };
    bucket.total += 1;
    if (answer.isCorrect === true) {
      bucket.correct += 1;
    }
    byQuestion.set(answer.quizQuestionId, bucket);
  }
  return [...byQuestion.entries()].map(([questionId, bucket]) => ({
    correct: bucket.correct,
    label: bucket.label,
    questionId,
    total: bucket.total,
  }));
}

function topicAccuracyInputs(answers: readonly AnswerRow[]): TopicAccuracyInput[] {
  const byTopic = new Map<string, { correct: number; name: string; total: number }>();
  for (const answer of answers) {
    if (!answer.scored || answer.topicId === null) {
      continue;
    }
    const bucket = byTopic.get(answer.topicId) ?? {
      correct: 0,
      name: answer.topicName ?? "Untitled topic",
      total: 0,
    };
    bucket.total += 1;
    if (answer.isCorrect === true) {
      bucket.correct += 1;
    }
    byTopic.set(answer.topicId, bucket);
  }
  return [...byTopic.entries()].map(([topicId, bucket]) => ({
    correct: bucket.correct,
    topicId,
    topicName: bucket.name,
    total: bucket.total,
  }));
}

// --- Teacher ------------------------------------------------------------

export interface NamedMetric {
  readonly id: string;
  readonly name: string;
  readonly value: number;
}

export interface TeacherAnalyticsDto {
  readonly averageScore: number;
  readonly completionRate: number;
  readonly difficultQuestions: readonly {
    label: string;
    questionId: string;
    accuracy: number;
    total: number;
  }[];
  readonly difficultTopics: readonly {
    topicId: string;
    topicName: string;
    accuracy: number;
    total: number;
  }[];
  readonly mostImprovedStudents: readonly NamedMetric[];
  readonly questionAccuracy: readonly {
    label: string;
    questionId: string;
    accuracy: number;
    total: number;
  }[];
  readonly quizPerformanceTrend: readonly { average: number; count: number; day: string }[];
  readonly studentEngagement: number;
  readonly studentsNeedingAttention: readonly NamedMetric[];
}

async function assertTeacherOwnsClass(classId: string, actor: AuthenticatedUser): Promise<void> {
  const record = await repository.findClassById(classId);
  if (!record) {
    throw notFound("Class not found.");
  }
  // ADMIN may view any class's analytics; a teacher only their own.
  if (actor.role !== "ADMIN" && record.teacherId !== actor.id) {
    throw forbidden("You do not manage this class.");
  }
}

/** Teacher analytics for one owned class. */
export async function getTeacherClassAnalytics(
  classId: string,
  actor: AuthenticatedUser,
): Promise<TeacherAnalyticsDto> {
  await assertTeacherOwnsClass(classId, actor);

  const [studentIds, quizIds] = await Promise.all([
    repository.listActiveStudentIds(classId),
    repository.listQuizIdsForClasses([classId]),
  ]);

  const [attempts, answers] = await Promise.all([
    repository.listGradedAttemptsForQuizzes(quizIds),
    repository.listAnswerOutcomesForQuizzes(quizIds),
  ]);
  const graded = toGradedAttempts(attempts);

  // Per-student score history for improvement + attention signals.
  const percentsByStudent = new Map<string, number[]>();
  for (const attempt of graded) {
    const percent = attemptScorePercent(attempt);
    if (percent === null) {
      continue;
    }
    const bucket = percentsByStudent.get(attempt.studentId) ?? [];
    bucket.push(percent);
    percentsByStudent.set(attempt.studentId, bucket);
  }

  const names = await repository.displayNamesByIds(studentIds);

  const improved = [...percentsByStudent.entries()]
    .map(([studentId, percents]) => {
      const trend = studentImprovement(studentId, percents);
      return {
        id: studentId,
        name: names.get(studentId) ?? "Student",
        value: round(trend.lateAverage - trend.earlyAverage),
      };
    })
    .filter((entry) => entry.value > 0)
    .sort((a, b) => b.value - a.value)
    .slice(0, 5);

  const attentionSignals = studentIds.map((studentId) => {
    const percents = percentsByStudent.get(studentId) ?? [];
    return {
      averageScore: percents.length > 0 ? round(average(percents)) : 0,
      completionRate: 0,
      studentId,
    };
  });
  // Completion rate per student (lesson completion) — batched sequentially to
  // keep the query count bounded; classes are modest in size.
  for (const signal of attentionSignals) {
    const completion = await repository.lessonCompletionForStudent(signal.studentId);
    (signal as { completionRate: number }).completionRate = round(
      percentage(completion.completed, completion.total),
    );
  }
  const needingAttention = studentsNeedingAttention(attentionSignals)
    .slice(0, 5)
    .map((signal) => ({
      id: signal.studentId,
      name: names.get(signal.studentId) ?? "Student",
      value: signal.averageScore,
    }));

  const classCompletion = attentionSignals.length
    ? round(average(attentionSignals.map((s) => s.completionRate)))
    : 0;
  const engagement = studentIds.length
    ? round(percentage(percentsByStudent.size, studentIds.length))
    : 0;

  const questionInputs = questionAccuracyInputs(answers);
  const topicInputs = topicAccuracyInputs(answers);
  const topicRanked = topicMastery(topicInputs);

  const trendInputs: TimeBucketInput[] = graded
    .filter((attempt) => attempt.submittedAt !== null)
    .map((attempt) => ({
      timestamp: attempt.submittedAt as number,
      value: attemptScorePercent(attempt) ?? 0,
    }));

  return {
    averageScore: averageScorePercent(graded),
    completionRate: classCompletion,
    difficultQuestions: difficultQuestions(questionInputs, { limit: 5, minAttempts: 1 }),
    difficultTopics: [...topicRanked].reverse().slice(0, 5),
    mostImprovedStudents: improved,
    questionAccuracy: questionInputs
      .map((q) => ({
        accuracy: round(percentage(q.correct, q.total)),
        label: q.label,
        questionId: q.questionId,
        total: q.total,
      }))
      .sort((a, b) => b.accuracy - a.accuracy),
    quizPerformanceTrend: dailyTrend(trendInputs),
    studentEngagement: engagement,
    studentsNeedingAttention: needingAttention,
  };
}

// --- Student ------------------------------------------------------------

export interface StudentAnalyticsDto {
  readonly accuracy: number;
  readonly averageResponseSeconds: number;
  readonly scoreHistory: readonly { day: string; average: number; count: number }[];
  readonly strengths: readonly { topicId: string; topicName: string; accuracy: number }[];
  readonly topicMastery: readonly {
    topicId: string;
    topicName: string;
    accuracy: number;
    total: number;
  }[];
  readonly weaknesses: readonly { topicId: string; topicName: string; accuracy: number }[];
  readonly xpProgress: readonly { day: string; xp: number }[];
}

/** A learner's own analytics. Students may only ever read their own id. */
export async function getStudentAnalytics(
  studentId: string,
  actor: AuthenticatedUser,
): Promise<StudentAnalyticsDto> {
  if (actor.role === "STUDENT" && actor.id !== studentId) {
    throw forbidden("You can only view your own analytics.");
  }
  if (actor.role === "PARENT") {
    const children = await repository.listChildrenForParent(actor.id);
    if (!children.some((child) => child.childId === studentId)) {
      throw forbidden("You can only view a linked child's analytics.");
    }
  }
  // TEACHER may view a student that belongs to one of their classes.
  if (actor.role === "TEACHER") {
    const classIds = await repository.listTeacherClassIds(actor.id);
    let member = false;
    for (const classId of classIds) {
      const ids = await repository.listActiveStudentIds(classId);
      if (ids.includes(studentId)) {
        member = true;
        break;
      }
    }
    if (!member) {
      throw forbidden("This student is not in your classes.");
    }
  }

  const since = new Date(Date.now() - 90 * DAY_MS);
  const [attempts, answers, ledger] = await Promise.all([
    repository.listGradedAttemptsForStudent(studentId),
    repository.listAnswerOutcomesForStudent(studentId),
    repository.listLedgerForStudent(studentId, since),
  ]);
  const graded = toGradedAttempts(attempts);

  const responseTimes = graded
    .map(attemptResponseSeconds)
    .filter((value): value is number => value !== null);

  const mastery = topicMastery(topicAccuracyInputs(answers));

  const scoreHistory = dailyTrend(
    graded
      .filter((attempt) => attempt.submittedAt !== null)
      .map((attempt) => ({
        timestamp: attempt.submittedAt as number,
        value: attemptScorePercent(attempt) ?? 0,
      })),
  );

  // Cumulative XP progress by day.
  const xpByDay = dailyTrend(
    ledger.map((point) => ({ timestamp: point.createdAt.getTime(), value: point.xpDelta })),
  );
  let cumulative = 0;
  const xpProgress = xpByDay.map((point) => {
    cumulative += point.average * point.count;
    return { day: point.day, xp: Math.round(cumulative) };
  });

  return {
    accuracy: accuracy(answers.map((a) => ({ isCorrect: a.isCorrect, scored: a.scored }))),
    averageResponseSeconds: round(average(responseTimes)),
    scoreHistory,
    strengths: strengths(mastery).map((t) => ({
      accuracy: t.accuracy,
      topicId: t.topicId,
      topicName: t.topicName,
    })),
    topicMastery: mastery,
    weaknesses: weaknesses(mastery).map((t) => ({
      accuracy: t.accuracy,
      topicId: t.topicId,
      topicName: t.topicName,
    })),
    xpProgress,
  };
}

// --- Parent -------------------------------------------------------------

export interface ParentChildAnalyticsDto {
  readonly assignmentCompletion: number;
  readonly attendanceAvailable: false;
  readonly childId: string;
  readonly childName: string;
  readonly learningTrend: readonly { day: string; average: number; count: number }[];
  readonly quizPerformance: number;
  readonly subjectPerformance: readonly { topicId: string; topicName: string; accuracy: number }[];
}

export interface ParentAnalyticsDto {
  readonly children: readonly ParentChildAnalyticsDto[];
  /** True when no parent-child link data model exists yet. */
  readonly noLinkedChildren: boolean;
}

/**
 * Parent analytics across linked children. There is no ParentStudentLink model
 * yet, so this returns no children (honest empty state) rather than exposing any
 * other student's data.
 */
export async function getParentAnalytics(actor: AuthenticatedUser): Promise<ParentAnalyticsDto> {
  const children = await repository.listChildrenForParent(actor.id);
  return { children: [], noLinkedChildren: children.length === 0 };
}

// --- Admin --------------------------------------------------------------

export interface AdminAnalyticsDto {
  readonly activeUsers: number;
  readonly classes: number;
  readonly engagementByDay: readonly { day: string; count: number }[];
  readonly performanceTrend: readonly { day: string; average: number; count: number }[];
  readonly platformActivityByDay: readonly { day: string; count: number }[];
  readonly quizzes: number;
}

/** Platform-wide aggregated analytics for admins (no per-student PII). */
export async function getAdminAnalytics(actor: AuthenticatedUser): Promise<AdminAnalyticsDto> {
  if (actor.role !== "ADMIN") {
    throw forbidden("Administrator access is required.");
  }
  const now = new Date();
  const since = new Date(now.getTime() - 30 * DAY_MS);

  const [counts, attempts, activity] = await Promise.all([
    repository.adminCounts(now),
    repository.listGradedAttemptsSince(since),
    repository.listPlatformActivitySince(since),
  ]);
  const graded = toGradedAttempts(attempts);

  const performanceTrend = dailyTrend(
    graded
      .filter((attempt) => attempt.submittedAt !== null)
      .map((attempt) => ({
        timestamp: attempt.submittedAt as number,
        value: attemptScorePercent(attempt) ?? 0,
      })),
  );
  const activityTrend = dailyTrend(
    activity.map((point) => ({ timestamp: point.createdAt.getTime(), value: 1 })),
  );

  return {
    activeUsers: counts.activeSessions,
    classes: counts.classes,
    engagementByDay: activityTrend.map((point) => ({ count: point.count, day: point.day })),
    performanceTrend,
    platformActivityByDay: activityTrend.map((point) => ({ count: point.count, day: point.day })),
    quizzes: counts.publishedQuizzes,
  };
}
