import { getDatabase } from "@belajargratis/database";
import type {
  Prisma,
  QuestionDifficulty,
  QuestionType,
  QuizAttemptStatus,
  QuizStatus,
} from "@belajargratis/database";

/**
 * Thin persistence layer for the quiz domain (quizzes, bank questions, quiz
 * questions, attempts, answers). All Prisma access flows through here with a
 * narrow select so the service stays free of Prisma specifics and is
 * unit-testable against a small interface.
 */

export { recordAuditLog } from "../auth/auth.repository";
export { findClassById, findMembership } from "../class/class.repository";

export interface QuizRecord {
  readonly availableFrom: Date | null;
  readonly availableUntil: Date | null;
  readonly classId: string | null;
  readonly createdAt: Date;
  readonly description: string | null;
  readonly id: string;
  readonly maxAttempts: number | null;
  readonly passingScore: number | null;
  readonly questionPoolSize: number | null;
  readonly randomizeAnswers: boolean;
  readonly randomizeQuestions: boolean;
  readonly showCorrectAnswer: boolean;
  readonly showExplanation: boolean;
  readonly status: QuizStatus;
  readonly teacherId: string;
  readonly timeLimitSeconds: number | null;
  readonly title: string;
  readonly updatedAt: Date;
}

export interface BankQuestionRecord {
  readonly archived: boolean;
  readonly createdAt: Date;
  readonly definition: Prisma.JsonValue;
  readonly difficulty: QuestionDifficulty | null;
  readonly id: string;
  readonly points: number;
  readonly prompt: string;
  readonly subjectId: string | null;
  readonly tags: readonly string[];
  readonly teacherId: string;
  readonly topicId: string | null;
  readonly type: QuestionType;
  readonly updatedAt: Date;
}

export interface QuizQuestionRecord {
  readonly createdAt: Date;
  readonly definition: Prisma.JsonValue;
  readonly id: string;
  readonly points: number;
  readonly position: number;
  readonly prompt: string;
  readonly quizId: string;
  readonly sourceBankQuestionId: string | null;
  readonly type: QuestionType;
  readonly updatedAt: Date;
}

export interface QuizAttemptRecord {
  readonly attemptNumber: number;
  readonly expiresAt: Date | null;
  readonly id: string;
  readonly maxScore: number | null;
  readonly passed: boolean | null;
  readonly questionOrder: readonly string[];
  readonly quizId: string;
  readonly score: number | null;
  readonly startedAt: Date;
  readonly status: QuizAttemptStatus;
  readonly studentId: string;
  readonly submittedAt: Date | null;
}

export interface QuizAnswerRecord {
  readonly attemptId: string;
  readonly id: string;
  readonly isCorrect: boolean | null;
  readonly pointsAwarded: number | null;
  readonly pointsPossible: number | null;
  readonly quizQuestionId: string;
  readonly response: Prisma.JsonValue;
  readonly scored: boolean;
}

export interface CreateQuizInput {
  readonly availableFrom: Date | null;
  readonly availableUntil: Date | null;
  readonly classId: string | null;
  readonly description: string | null;
  readonly maxAttempts: number | null;
  readonly passingScore: number | null;
  readonly questionPoolSize: number | null;
  readonly randomizeAnswers: boolean;
  readonly randomizeQuestions: boolean;
  readonly showCorrectAnswer: boolean;
  readonly showExplanation: boolean;
  readonly teacherId: string;
  readonly timeLimitSeconds: number | null;
  readonly title: string;
}

export interface UpdateQuizInput {
  readonly availableFrom?: Date | null;
  readonly availableUntil?: Date | null;
  readonly classId?: string | null;
  readonly description?: string | null;
  readonly maxAttempts?: number | null;
  readonly passingScore?: number | null;
  readonly questionPoolSize?: number | null;
  readonly randomizeAnswers?: boolean;
  readonly randomizeQuestions?: boolean;
  readonly showCorrectAnswer?: boolean;
  readonly showExplanation?: boolean;
  readonly timeLimitSeconds?: number | null;
  readonly title?: string;
}

export interface CreateBankQuestionInput {
  readonly definition: Prisma.InputJsonValue;
  readonly difficulty: QuestionDifficulty | null;
  readonly points: number;
  readonly prompt: string;
  readonly subjectId: string | null;
  readonly tags: readonly string[];
  readonly teacherId: string;
  readonly topicId: string | null;
  readonly type: QuestionType;
}

export interface UpdateBankQuestionInput {
  readonly archived?: boolean;
  readonly definition?: Prisma.InputJsonValue;
  readonly difficulty?: QuestionDifficulty | null;
  readonly points?: number;
  readonly prompt?: string;
  readonly subjectId?: string | null;
  readonly tags?: readonly string[];
  readonly topicId?: string | null;
  readonly type?: QuestionType;
}

export interface ListBankQuestionsFilter {
  readonly difficulty?: QuestionDifficulty;
  readonly includeArchived: boolean;
  readonly search?: string;
  readonly subjectId?: string;
  readonly tag?: string;
  readonly topicId?: string;
}

export interface CreateQuizQuestionInput {
  readonly definition: Prisma.InputJsonValue;
  readonly points: number;
  readonly position: number;
  readonly prompt: string;
  readonly quizId: string;
  readonly sourceBankQuestionId: string | null;
  readonly type: QuestionType;
}

export interface CreateAttemptInput {
  readonly attemptNumber: number;
  readonly expiresAt: Date | null;
  readonly questionOrder: readonly string[];
  readonly quizId: string;
  readonly studentId: string;
}

export interface AttemptAnswerInput {
  readonly isCorrect: boolean | null;
  readonly pointsAwarded: number | null;
  readonly pointsPossible: number | null;
  readonly quizQuestionId: string;
  readonly response: Prisma.InputJsonValue;
  readonly scored: boolean;
}

export interface FinalizeAttemptInput {
  readonly answers: readonly AttemptAnswerInput[];
  readonly attemptId: string;
  readonly maxScore: number;
  readonly passed: boolean | null;
  readonly score: number;
}

const quizSelect = {
  availableFrom: true,
  availableUntil: true,
  classId: true,
  createdAt: true,
  description: true,
  id: true,
  maxAttempts: true,
  passingScore: true,
  questionPoolSize: true,
  randomizeAnswers: true,
  randomizeQuestions: true,
  showCorrectAnswer: true,
  showExplanation: true,
  status: true,
  teacherId: true,
  timeLimitSeconds: true,
  title: true,
  updatedAt: true,
} as const;

const bankQuestionSelect = {
  archived: true,
  createdAt: true,
  definition: true,
  difficulty: true,
  id: true,
  points: true,
  prompt: true,
  subjectId: true,
  tags: true,
  teacherId: true,
  topicId: true,
  type: true,
  updatedAt: true,
} as const;

const quizQuestionSelect = {
  createdAt: true,
  definition: true,
  id: true,
  points: true,
  position: true,
  prompt: true,
  quizId: true,
  sourceBankQuestionId: true,
  type: true,
  updatedAt: true,
} as const;

const attemptSelect = {
  attemptNumber: true,
  expiresAt: true,
  id: true,
  maxScore: true,
  passed: true,
  questionOrder: true,
  quizId: true,
  score: true,
  startedAt: true,
  status: true,
  studentId: true,
  submittedAt: true,
} as const;

const answerSelect = {
  attemptId: true,
  id: true,
  isCorrect: true,
  pointsAwarded: true,
  pointsPossible: true,
  quizQuestionId: true,
  response: true,
  scored: true,
} as const;

export async function createQuiz(input: CreateQuizInput): Promise<QuizRecord> {
  return getDatabase().quiz.create({ data: { ...input }, select: quizSelect });
}

export async function findQuizById(id: string): Promise<QuizRecord | null> {
  return getDatabase().quiz.findUnique({ select: quizSelect, where: { id } });
}

export async function updateQuiz(id: string, input: UpdateQuizInput): Promise<QuizRecord> {
  return getDatabase().quiz.update({ data: { ...input }, select: quizSelect, where: { id } });
}

export async function setQuizStatus(id: string, status: QuizStatus): Promise<QuizRecord> {
  return getDatabase().quiz.update({ data: { status }, select: quizSelect, where: { id } });
}

export async function listQuizzesForTeacher(teacherId: string): Promise<QuizRecord[]> {
  return getDatabase().quiz.findMany({
    orderBy: { createdAt: "desc" },
    select: quizSelect,
    where: { teacherId },
  });
}

export async function listPublishedQuizzesForClass(classId: string): Promise<QuizRecord[]> {
  return getDatabase().quiz.findMany({
    orderBy: { createdAt: "desc" },
    select: quizSelect,
    where: { classId, status: "PUBLISHED" },
  });
}

export async function createBankQuestion(
  input: CreateBankQuestionInput,
): Promise<BankQuestionRecord> {
  return getDatabase().bankQuestion.create({
    data: {
      definition: input.definition,
      difficulty: input.difficulty,
      points: input.points,
      prompt: input.prompt,
      subjectId: input.subjectId,
      tags: [...input.tags],
      teacherId: input.teacherId,
      topicId: input.topicId,
      type: input.type,
    },
    select: bankQuestionSelect,
  });
}

export async function findBankQuestionById(id: string): Promise<BankQuestionRecord | null> {
  return getDatabase().bankQuestion.findUnique({ select: bankQuestionSelect, where: { id } });
}

export async function updateBankQuestion(
  id: string,
  input: UpdateBankQuestionInput,
): Promise<BankQuestionRecord> {
  return getDatabase().bankQuestion.update({
    data: {
      archived: input.archived,
      definition: input.definition,
      difficulty: input.difficulty,
      points: input.points,
      prompt: input.prompt,
      subjectId: input.subjectId,
      tags: input.tags ? [...input.tags] : undefined,
      topicId: input.topicId,
      type: input.type,
    },
    select: bankQuestionSelect,
    where: { id },
  });
}

export async function deleteBankQuestion(id: string): Promise<void> {
  await getDatabase().bankQuestion.delete({ where: { id } });
}

export async function listBankQuestions(
  teacherId: string,
  filter: ListBankQuestionsFilter,
): Promise<BankQuestionRecord[]> {
  return getDatabase().bankQuestion.findMany({
    orderBy: { createdAt: "desc" },
    select: bankQuestionSelect,
    where: {
      teacherId,
      ...(filter.includeArchived ? {} : { archived: false }),
      ...(filter.difficulty ? { difficulty: filter.difficulty } : {}),
      ...(filter.subjectId ? { subjectId: filter.subjectId } : {}),
      ...(filter.topicId ? { topicId: filter.topicId } : {}),
      ...(filter.tag ? { tags: { has: filter.tag } } : {}),
      ...(filter.search ? { prompt: { contains: filter.search, mode: "insensitive" } } : {}),
    },
  });
}

export async function createQuizQuestion(
  input: CreateQuizQuestionInput,
): Promise<QuizQuestionRecord> {
  return getDatabase().quizQuestion.create({ data: { ...input }, select: quizQuestionSelect });
}

export async function findQuizQuestionById(id: string): Promise<QuizQuestionRecord | null> {
  return getDatabase().quizQuestion.findUnique({ select: quizQuestionSelect, where: { id } });
}

export async function listQuizQuestions(quizId: string): Promise<QuizQuestionRecord[]> {
  return getDatabase().quizQuestion.findMany({
    orderBy: { position: "asc" },
    select: quizQuestionSelect,
    where: { quizId },
  });
}

export async function countQuizQuestions(quizId: string): Promise<number> {
  return getDatabase().quizQuestion.count({ where: { quizId } });
}

export async function deleteQuizQuestion(id: string): Promise<void> {
  await getDatabase().quizQuestion.delete({ where: { id } });
}

/**
 * Reorders a quiz's questions atomically: every position write happens inside a
 * single $transaction so a mid-flight failure can never leave the quiz in a
 * partially reordered state.
 */
export async function reorderQuizQuestions(orderedIds: readonly string[]): Promise<void> {
  const db = getDatabase();
  await db.$transaction(
    orderedIds.map((id, index) =>
      db.quizQuestion.update({ data: { position: index }, where: { id } }),
    ),
  );
}

export async function createAttempt(input: CreateAttemptInput): Promise<QuizAttemptRecord> {
  return getDatabase().quizAttempt.create({
    data: {
      attemptNumber: input.attemptNumber,
      expiresAt: input.expiresAt,
      questionOrder: [...input.questionOrder],
      quizId: input.quizId,
      studentId: input.studentId,
    },
    select: attemptSelect,
  });
}

export async function findAttemptById(id: string): Promise<QuizAttemptRecord | null> {
  return getDatabase().quizAttempt.findUnique({ select: attemptSelect, where: { id } });
}

export async function countAttempts(quizId: string, studentId: string): Promise<number> {
  return getDatabase().quizAttempt.count({ where: { quizId, studentId } });
}

export async function listAnswersForAttempt(attemptId: string): Promise<QuizAnswerRecord[]> {
  return getDatabase().quizAnswer.findMany({ select: answerSelect, where: { attemptId } });
}

/**
 * Persists scored answers and finalizes the attempt (score/maxScore/passed +
 * SUBMITTED) atomically so a partially-scored attempt can never be observed.
 */
export async function finalizeAttempt(input: FinalizeAttemptInput): Promise<QuizAttemptRecord> {
  const db = getDatabase();
  return db.$transaction(async (tx) => {
    await tx.quizAnswer.createMany({
      data: input.answers.map((answer) => ({
        attemptId: input.attemptId,
        isCorrect: answer.isCorrect,
        pointsAwarded: answer.pointsAwarded,
        pointsPossible: answer.pointsPossible,
        quizQuestionId: answer.quizQuestionId,
        response: answer.response,
        scored: answer.scored,
      })),
    });
    return tx.quizAttempt.update({
      data: {
        maxScore: input.maxScore,
        passed: input.passed,
        score: input.score,
        status: "SUBMITTED",
        submittedAt: new Date(),
      },
      select: attemptSelect,
      where: { id: input.attemptId },
    });
  });
}

export async function markAttemptExpired(id: string): Promise<QuizAttemptRecord> {
  return getDatabase().quizAttempt.update({
    data: { status: "EXPIRED" },
    select: attemptSelect,
    where: { id },
  });
}
