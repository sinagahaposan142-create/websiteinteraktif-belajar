import { EngineError, getHandler, scoreAnswer } from "@belajargratis/quiz-engine";
import type { QuestionType } from "@belajargratis/quiz-engine";
import type { AuthenticatedUser } from "@belajargratis/shared-types";
import { AppError } from "@belajargratis/utils";
import type {
  AddQuizQuestionInput,
  CreateBankQuestionInput,
  CreateQuizInput,
  ListBankQuestionsQuery,
  ReorderQuizQuestionsInput,
  SubmitAttemptInput,
  UpdateBankQuestionInput,
  UpdateQuizInput,
} from "@belajargratis/validation";

import type { RequestContext } from "../auth/request-context";
import { recordGamificationEvent } from "../gamification";
import * as repository from "./quiz.repository";

// --- DTOs ---------------------------------------------------------------

export interface QuizDto {
  readonly availableFrom: string | null;
  readonly availableUntil: string | null;
  readonly classId: string | null;
  readonly createdAt: string;
  readonly description: string | null;
  readonly id: string;
  readonly maxAttempts: number | null;
  readonly passingScore: number | null;
  readonly questionPoolSize: number | null;
  readonly randomizeAnswers: boolean;
  readonly randomizeQuestions: boolean;
  readonly showCorrectAnswer: boolean;
  readonly showExplanation: boolean;
  readonly status: string;
  readonly teacherId: string;
  readonly timeLimitSeconds: number | null;
  readonly title: string;
  readonly updatedAt: string;
}

export interface BankQuestionDto {
  readonly archived: boolean;
  readonly createdAt: string;
  readonly definition: unknown;
  readonly difficulty: string | null;
  readonly id: string;
  readonly points: number;
  readonly prompt: string;
  readonly subjectId: string | null;
  readonly tags: readonly string[];
  readonly teacherId: string;
  readonly topicId: string | null;
  readonly type: string;
  readonly updatedAt: string;
}

/** Teacher-facing question DTO: includes the full definition (answer keys). */
export interface QuizQuestionDto {
  readonly definition: unknown;
  readonly id: string;
  readonly points: number;
  readonly position: number;
  readonly prompt: string;
  readonly quizId: string;
  readonly sourceBankQuestionId: string | null;
  readonly type: string;
}

/** A single renderable image option served to a student (never a scoring key). */
export interface ServedImageOptionDto {
  readonly id: string;
  readonly imageUrl: string;
}

/**
 * Student-facing question DTO used while taking an attempt. It NEVER carries the
 * definition (which holds correct answers / scoring keys). Only the public parts
 * of the definition are exposed: plain option ids via `options`, and (for
 * IMAGE_CHOICE) the id + imageUrl pairs via `imageOptions`. Neither carries the
 * correct option id, acceptable answers, or explanation.
 */
export interface ServedQuestionDto {
  readonly id: string;
  readonly imageOptions: readonly ServedImageOptionDto[] | null;
  readonly options: readonly string[] | null;
  readonly points: number;
  readonly position: number;
  readonly prompt: string;
  readonly type: string;
}

export interface ServedQuizDto {
  readonly attemptId: string;
  readonly expiresAt: string | null;
  readonly questions: readonly ServedQuestionDto[];
  readonly quizId: string;
  readonly startedAt: string;
  readonly timeLimitSeconds: number | null;
  readonly title: string;
}

/** Per-question result. correctAnswer/explanation revealed only when allowed. */
export interface AttemptQuestionResultDto {
  readonly correctAnswer: unknown | null;
  readonly explanation: string | null;
  readonly isCorrect: boolean | null;
  readonly pointsAwarded: number | null;
  readonly pointsPossible: number | null;
  readonly prompt: string;
  readonly quizQuestionId: string;
  readonly scored: boolean;
  readonly type: string;
}

export interface AttemptResultDto {
  readonly attemptId: string;
  /**
   * True when the attempt expired before being submitted. Such an attempt was
   * never scored, so `questions` is empty and score/maxScore/passed are null;
   * this flag lets the caller distinguish "expired, never scored" from a genuine
   * submission with zero answers.
   */
  readonly expired: boolean;
  readonly maxScore: number | null;
  readonly passed: boolean | null;
  readonly questions: readonly AttemptQuestionResultDto[];
  readonly score: number | null;
  readonly scorePercent: number | null;
  readonly status: string;
  readonly submittedAt: string | null;
}

// --- Error helpers ------------------------------------------------------

function badRequest(message: string): AppError {
  return new AppError(message, { code: "BAD_REQUEST", expose: true, statusCode: 400 });
}

function conflict(message: string): AppError {
  return new AppError(message, { code: "CONFLICT", expose: true, statusCode: 409 });
}

function forbidden(message: string): AppError {
  return new AppError(message, { code: "FORBIDDEN", expose: true, statusCode: 403 });
}

function notFound(message: string): AppError {
  return new AppError(message, { code: "NOT_FOUND", expose: true, statusCode: 404 });
}

/** Maps a framework-agnostic EngineError onto the platform AppError contract. */
function mapEngineError(error: unknown): never {
  if (error instanceof EngineError) {
    if (error.code === "UNKNOWN_QUESTION_TYPE") {
      throw badRequest(error.message);
    }
    throw new AppError(error.message, {
      code: "VALIDATION_ERROR",
      expose: true,
      statusCode: 422,
    });
  }
  throw error;
}

// --- DTO mapping --------------------------------------------------------

function toQuizDto(record: repository.QuizRecord): QuizDto {
  return {
    availableFrom: record.availableFrom ? record.availableFrom.toISOString() : null,
    availableUntil: record.availableUntil ? record.availableUntil.toISOString() : null,
    classId: record.classId,
    createdAt: record.createdAt.toISOString(),
    description: record.description,
    id: record.id,
    maxAttempts: record.maxAttempts,
    passingScore: record.passingScore,
    questionPoolSize: record.questionPoolSize,
    randomizeAnswers: record.randomizeAnswers,
    randomizeQuestions: record.randomizeQuestions,
    showCorrectAnswer: record.showCorrectAnswer,
    showExplanation: record.showExplanation,
    status: record.status,
    teacherId: record.teacherId,
    timeLimitSeconds: record.timeLimitSeconds,
    title: record.title,
    updatedAt: record.updatedAt.toISOString(),
  };
}

function toBankQuestionDto(record: repository.BankQuestionRecord): BankQuestionDto {
  return {
    archived: record.archived,
    createdAt: record.createdAt.toISOString(),
    definition: record.definition,
    difficulty: record.difficulty,
    id: record.id,
    points: record.points,
    prompt: record.prompt,
    subjectId: record.subjectId,
    tags: record.tags,
    teacherId: record.teacherId,
    topicId: record.topicId,
    type: record.type,
    updatedAt: record.updatedAt.toISOString(),
  };
}

function toQuizQuestionDto(record: repository.QuizQuestionRecord): QuizQuestionDto {
  return {
    definition: record.definition,
    id: record.id,
    points: record.points,
    position: record.position,
    prompt: record.prompt,
    quizId: record.quizId,
    sourceBankQuestionId: record.sourceBankQuestionId,
    type: record.type,
  };
}

// --- Definition helpers (no answer-key leakage) -------------------------

function asRecord(value: unknown): Record<string, unknown> | null {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

/**
 * Extracts only the renderable flat option ids from a question definition (the
 * `optionIds` shape used by MULTIPLE_CHOICE / MULTIPLE_SELECT / TRUE_FALSE).
 * Correct answers / scoring keys are intentionally NOT read here — this and
 * {@link publicImageOptions} are the sole paths by which a definition is exposed
 * to a student, and they must never leak keys.
 *
 * MATCHING / ORDERING / FILL_IN_THE_BLANK / NUMERIC / SHORT_ANSWER return null
 * here on purpose: their renderable data is not a flat option list, and exposing
 * their definition fields (correctOrder, pairs, acceptableAnswers, ...) would
 * leak the answer key. Those types are authored with the prompt carrying the
 * renderable content, so the served DTO intentionally exposes only the prompt.
 */
function publicOptions(definition: unknown, randomize: boolean): readonly string[] | null {
  const record = asRecord(definition);
  if (!record) {
    return null;
  }
  const optionIds = record["optionIds"];
  if (!Array.isArray(optionIds) || !optionIds.every((id): id is string => typeof id === "string")) {
    return null;
  }
  return randomize ? shuffle(optionIds) : optionIds;
}

/**
 * Extracts the renderable IMAGE_CHOICE options (`options: [{id, imageUrl}]`) so
 * students can see the pictures to choose from. It reads ONLY the id + imageUrl
 * pair and never touches `correctOptionId`, so the scoring key stays withheld.
 * Returns null for any other definition shape.
 */
function publicImageOptions(
  definition: unknown,
  randomize: boolean,
): readonly ServedImageOptionDto[] | null {
  const record = asRecord(definition);
  if (!record) {
    return null;
  }
  const options = record["options"];
  if (!Array.isArray(options)) {
    return null;
  }
  const parsed: ServedImageOptionDto[] = [];
  for (const option of options) {
    const optionRecord = asRecord(option);
    const id = optionRecord?.["id"];
    const imageUrl = optionRecord?.["imageUrl"];
    if (typeof id !== "string" || typeof imageUrl !== "string") {
      return null;
    }
    parsed.push({ id, imageUrl });
  }
  return randomize ? shuffle(parsed) : parsed;
}

/** Reads an optional explanation string from a definition, if the author set one. */
function explanationOf(definition: unknown): string | null {
  const record = asRecord(definition);
  const explanation = record?.["explanation"];
  return typeof explanation === "string" ? explanation : null;
}

/** Fisher-Yates shuffle over a copy; never mutates the input. */
function shuffle<T>(input: readonly T[]): T[] {
  const items = [...input];
  for (let i = items.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    const a = items[i];
    const b = items[j];
    if (a !== undefined && b !== undefined) {
      items[i] = b;
      items[j] = a;
    }
  }
  return items;
}

// --- Ownership / access helpers -----------------------------------------

async function loadOwnedQuiz(
  quizId: string,
  actor: AuthenticatedUser,
): Promise<repository.QuizRecord> {
  const quiz = await repository.findQuizById(quizId);
  if (!quiz) {
    throw notFound("Quiz not found.");
  }
  if (quiz.teacherId !== actor.id) {
    throw forbidden("You do not manage this quiz.");
  }
  return quiz;
}

async function loadOwnedBankQuestion(
  id: string,
  actor: AuthenticatedUser,
): Promise<repository.BankQuestionRecord> {
  const question = await repository.findBankQuestionById(id);
  if (!question) {
    throw notFound("Bank question not found.");
  }
  if (question.teacherId !== actor.id) {
    throw forbidden("You do not manage this bank question.");
  }
  return question;
}

/** A student may reach a published quiz only through its class membership. */
async function assertStudentCanAccess(
  quiz: repository.QuizRecord,
  actor: AuthenticatedUser,
): Promise<void> {
  if (quiz.status !== "PUBLISHED") {
    throw forbidden("This quiz is not available.");
  }
  if (quiz.classId) {
    const membership = await repository.findMembership(quiz.classId, actor.id);
    if (!membership || membership.status !== "ACTIVE") {
      throw forbidden("You are not a member of this quiz's class.");
    }
  }
}

// --- Quiz authoring -----------------------------------------------------

/** Teacher creates a DRAFT quiz they own; class scoping is optional. */
export async function createQuiz(
  input: CreateQuizInput,
  actor: AuthenticatedUser,
  context: RequestContext,
): Promise<QuizDto> {
  if (input.classId) {
    const classRecord = await repository.findClassById(input.classId);
    if (!classRecord) {
      throw notFound("Class not found.");
    }
    if (classRecord.teacherId !== actor.id) {
      throw forbidden("You do not manage this class.");
    }
  }

  const record = await repository.createQuiz({
    availableFrom: input.availableFrom ?? null,
    availableUntil: input.availableUntil ?? null,
    classId: input.classId ?? null,
    description: input.description ?? null,
    maxAttempts: input.maxAttempts ?? null,
    passingScore: input.passingScore ?? null,
    questionPoolSize: input.questionPoolSize ?? null,
    randomizeAnswers: input.randomizeAnswers ?? false,
    randomizeQuestions: input.randomizeQuestions ?? false,
    showCorrectAnswer: input.showCorrectAnswer ?? false,
    showExplanation: input.showExplanation ?? false,
    teacherId: actor.id,
    timeLimitSeconds: input.timeLimitSeconds ?? null,
    title: input.title,
  });

  await repository.recordAuditLog({
    action: "quiz.create",
    actorId: actor.id,
    ipAddress: context.ipAddress,
    targetId: record.id,
    targetType: "quiz",
    userAgent: context.userAgent,
  });

  return toQuizDto(record);
}

/** Teacher edits a quiz they own (title/description + settings). */
export async function updateQuiz(
  quizId: string,
  input: UpdateQuizInput,
  actor: AuthenticatedUser,
  context: RequestContext,
): Promise<QuizDto> {
  await loadOwnedQuiz(quizId, actor);

  // Re-parenting authorization: when the caller changes classId, verify the
  // actor owns the target class exactly as createQuiz does. Without this a
  // teacher could attach their quiz to another teacher's class (and thereby
  // surface it to a class they do not control). Setting classId to null
  // (detaching to a standalone quiz) is always allowed.
  if (input.classId) {
    const classRecord = await repository.findClassById(input.classId);
    if (!classRecord) {
      throw notFound("Class not found.");
    }
    if (classRecord.teacherId !== actor.id) {
      throw forbidden("You do not manage this class.");
    }
  }

  const record = await repository.updateQuiz(quizId, {
    availableFrom: input.availableFrom,
    availableUntil: input.availableUntil,
    classId: input.classId,
    description: input.description,
    maxAttempts: input.maxAttempts,
    passingScore: input.passingScore,
    questionPoolSize: input.questionPoolSize,
    randomizeAnswers: input.randomizeAnswers,
    randomizeQuestions: input.randomizeQuestions,
    showCorrectAnswer: input.showCorrectAnswer,
    showExplanation: input.showExplanation,
    timeLimitSeconds: input.timeLimitSeconds,
    title: input.title,
  });

  await repository.recordAuditLog({
    action: "quiz.update",
    actorId: actor.id,
    ipAddress: context.ipAddress,
    targetId: quizId,
    targetType: "quiz",
    userAgent: context.userAgent,
  });

  return toQuizDto(record);
}

/** Teacher publishes a quiz (DRAFT -> PUBLISHED). Requires at least one question. */
export async function publishQuiz(
  quizId: string,
  actor: AuthenticatedUser,
  context: RequestContext,
): Promise<QuizDto> {
  await loadOwnedQuiz(quizId, actor);

  const questionCount = await repository.countQuizQuestions(quizId);
  if (questionCount === 0) {
    throw badRequest("A quiz must have at least one question before publishing.");
  }

  const record = await repository.setQuizStatus(quizId, "PUBLISHED");

  await repository.recordAuditLog({
    action: "quiz.publish",
    actorId: actor.id,
    ipAddress: context.ipAddress,
    targetId: quizId,
    targetType: "quiz",
    userAgent: context.userAgent,
  });

  return toQuizDto(record);
}

/** Teacher archives a quiz they own. */
export async function archiveQuiz(
  quizId: string,
  actor: AuthenticatedUser,
  context: RequestContext,
): Promise<QuizDto> {
  await loadOwnedQuiz(quizId, actor);

  const record = await repository.setQuizStatus(quizId, "ARCHIVED");

  await repository.recordAuditLog({
    action: "quiz.archive",
    actorId: actor.id,
    ipAddress: context.ipAddress,
    targetId: quizId,
    targetType: "quiz",
    userAgent: context.userAgent,
  });

  return toQuizDto(record);
}

/** Teachers see their own quizzes; students see published quizzes in their class. */
export async function listQuizzes(actor: AuthenticatedUser, classId?: string): Promise<QuizDto[]> {
  if (actor.role === "STUDENT") {
    if (!classId) {
      return [];
    }
    const membership = await repository.findMembership(classId, actor.id);
    if (!membership || membership.status !== "ACTIVE") {
      throw forbidden("You are not a member of this class.");
    }
    const records = await repository.listPublishedQuizzesForClass(classId);
    return records.map(toQuizDto);
  }

  const records = await repository.listQuizzesForTeacher(actor.id);
  const filtered = classId ? records.filter((quiz) => quiz.classId === classId) : records;
  return filtered.map(toQuizDto);
}

/** Loads a quiz for the owning teacher or an eligible student. */
export async function getQuiz(quizId: string, actor: AuthenticatedUser): Promise<QuizDto> {
  const quiz = await repository.findQuizById(quizId);
  if (!quiz) {
    throw notFound("Quiz not found.");
  }
  if (quiz.teacherId === actor.id) {
    return toQuizDto(quiz);
  }
  await assertStudentCanAccess(quiz, actor);
  return toQuizDto(quiz);
}

// --- Question bank ------------------------------------------------------

export async function createBankQuestion(
  input: CreateBankQuestionInput,
  actor: AuthenticatedUser,
  context: RequestContext,
): Promise<BankQuestionDto> {
  // Deep authoring validation is delegated to the engine so the same rules apply
  // everywhere. The returned normalized definition is what we persist.
  let normalizedDefinition: unknown;
  try {
    normalizedDefinition = validateDefinition(input.type, input.definition);
  } catch (error) {
    mapEngineError(error);
  }

  const record = await repository.createBankQuestion({
    definition: normalizedDefinition as repository.CreateBankQuestionInput["definition"],
    difficulty: input.difficulty ?? null,
    points: input.points,
    prompt: input.prompt,
    subjectId: input.subjectId ?? null,
    tags: input.tags,
    teacherId: actor.id,
    topicId: input.topicId ?? null,
    type: input.type,
  });

  await repository.recordAuditLog({
    action: "bank-question.create",
    actorId: actor.id,
    ipAddress: context.ipAddress,
    targetId: record.id,
    targetType: "bank-question",
    userAgent: context.userAgent,
  });

  return toBankQuestionDto(record);
}

export async function updateBankQuestion(
  id: string,
  input: UpdateBankQuestionInput,
  actor: AuthenticatedUser,
  context: RequestContext,
): Promise<BankQuestionDto> {
  const existing = await loadOwnedBankQuestion(id, actor);

  // If the definition or type changes, re-validate the resulting shape.
  if (input.definition !== undefined || input.type !== undefined) {
    const type = input.type ?? existing.type;
    const definition = input.definition ?? existing.definition;
    try {
      validateDefinition(type, definition);
    } catch (error) {
      mapEngineError(error);
    }
  }

  const record = await repository.updateBankQuestion(id, {
    archived: input.archived,
    definition: input.definition as repository.UpdateBankQuestionInput["definition"],
    difficulty: input.difficulty,
    points: input.points,
    prompt: input.prompt,
    subjectId: input.subjectId,
    tags: input.tags,
    topicId: input.topicId,
    type: input.type,
  });

  await repository.recordAuditLog({
    action: "bank-question.update",
    actorId: actor.id,
    ipAddress: context.ipAddress,
    targetId: id,
    targetType: "bank-question",
    userAgent: context.userAgent,
  });

  return toBankQuestionDto(record);
}

export async function deleteBankQuestion(
  id: string,
  actor: AuthenticatedUser,
  context: RequestContext,
): Promise<void> {
  await loadOwnedBankQuestion(id, actor);
  await repository.deleteBankQuestion(id);
  await repository.recordAuditLog({
    action: "bank-question.delete",
    actorId: actor.id,
    ipAddress: context.ipAddress,
    targetId: id,
    targetType: "bank-question",
    userAgent: context.userAgent,
  });
}

export async function archiveBankQuestion(
  id: string,
  actor: AuthenticatedUser,
  context: RequestContext,
): Promise<BankQuestionDto> {
  await loadOwnedBankQuestion(id, actor);
  const record = await repository.updateBankQuestion(id, { archived: true });
  await repository.recordAuditLog({
    action: "bank-question.archive",
    actorId: actor.id,
    ipAddress: context.ipAddress,
    targetId: id,
    targetType: "bank-question",
    userAgent: context.userAgent,
  });
  return toBankQuestionDto(record);
}

/** Lists the actor's own bank questions with search/filter applied. */
export async function listBankQuestions(
  query: ListBankQuestionsQuery,
  actor: AuthenticatedUser,
): Promise<BankQuestionDto[]> {
  const records = await repository.listBankQuestions(actor.id, {
    difficulty: query.difficulty,
    includeArchived: query.includeArchived,
    search: query.search,
    subjectId: query.subjectId,
    tag: query.tag,
    topicId: query.topicId,
  });
  return records.map(toBankQuestionDto);
}

// --- Quiz questions -----------------------------------------------------

/**
 * Adds a question to a quiz, either inline or by pulling from the bank. Bank
 * pulls COPY the type/prompt/definition/points into a quiz-local snapshot
 * (sourceBankQuestionId keeps provenance) so later edits to the bank question
 * never mutate a published quiz.
 */
export async function addQuizQuestion(
  quizId: string,
  input: AddQuizQuestionInput,
  actor: AuthenticatedUser,
  context: RequestContext,
): Promise<QuizQuestionDto> {
  await loadOwnedQuiz(quizId, actor);

  const nextPosition = input.position ?? (await repository.countQuizQuestions(quizId));

  let type: repository.QuizQuestionRecord["type"];
  let prompt: string;
  let points: number;
  let definition: unknown;
  let sourceBankQuestionId: string | null = null;

  if (input.sourceBankQuestionId) {
    const bankQuestion = await loadOwnedBankQuestion(input.sourceBankQuestionId, actor);
    type = bankQuestion.type;
    prompt = bankQuestion.prompt;
    points = bankQuestion.points;
    definition = bankQuestion.definition;
    sourceBankQuestionId = bankQuestion.id;
  } else {
    // Inline authoring — presence guaranteed by the validation schema.
    type = input.type as repository.QuizQuestionRecord["type"];
    prompt = input.prompt as string;
    points = input.points ?? 1;
    definition = input.definition;
    try {
      validateDefinition(type, definition);
    } catch (error) {
      mapEngineError(error);
    }
  }

  const record = await repository.createQuizQuestion({
    definition: definition as repository.CreateQuizQuestionInput["definition"],
    points,
    position: nextPosition,
    prompt,
    quizId,
    sourceBankQuestionId,
    type,
  });

  await repository.recordAuditLog({
    action: "quiz.question.add",
    actorId: actor.id,
    ipAddress: context.ipAddress,
    targetId: quizId,
    targetType: "quiz-question",
    userAgent: context.userAgent,
  });

  return toQuizQuestionDto(record);
}

/** Lists a quiz's questions (teacher-facing, includes definitions). */
export async function listQuizQuestions(
  quizId: string,
  actor: AuthenticatedUser,
): Promise<QuizQuestionDto[]> {
  await loadOwnedQuiz(quizId, actor);
  const records = await repository.listQuizQuestions(quizId);
  return records.map(toQuizQuestionDto);
}

/** Reorders a quiz's questions to match the given id order. */
export async function reorderQuizQuestions(
  quizId: string,
  input: ReorderQuizQuestionsInput,
  actor: AuthenticatedUser,
): Promise<QuizQuestionDto[]> {
  await loadOwnedQuiz(quizId, actor);
  const existing = await repository.listQuizQuestions(quizId);
  const existingIds = new Set(existing.map((question) => question.id));

  if (
    input.questionIds.length !== existing.length ||
    !input.questionIds.every((id) => existingIds.has(id))
  ) {
    throw badRequest("The provided question ids must match this quiz's questions exactly.");
  }

  // Atomic reorder: all position writes commit together (see repository) so a
  // failure part-way cannot leave the quiz in a mixed ordering.
  await repository.reorderQuizQuestions(input.questionIds);

  const reordered = await repository.listQuizQuestions(quizId);
  return reordered.map(toQuizQuestionDto);
}

/** Removes a question from a quiz the actor owns. */
export async function removeQuizQuestion(
  quizId: string,
  questionId: string,
  actor: AuthenticatedUser,
): Promise<void> {
  await loadOwnedQuiz(quizId, actor);
  const question = await repository.findQuizQuestionById(questionId);
  if (!question || question.quizId !== quizId) {
    throw notFound("Quiz question not found.");
  }
  await repository.deleteQuizQuestion(questionId);
}

// --- Attempt lifecycle --------------------------------------------------

/**
 * Starts an attempt for a student. Enforces the availability window and
 * maxAttempts, applies randomizeQuestions + questionPoolSize when selecting the
 * served questions, computes expiresAt from timeLimitSeconds, and returns a
 * STUDENT-SAFE DTO with NO correct answers / scoring keys / explanations.
 */
export async function startAttempt(
  quizId: string,
  actor: AuthenticatedUser,
  context: RequestContext,
): Promise<ServedQuizDto> {
  const quiz = await repository.findQuizById(quizId);
  if (!quiz) {
    throw notFound("Quiz not found.");
  }
  await assertStudentCanAccess(quiz, actor);

  const now = new Date();
  if (quiz.availableFrom && now < quiz.availableFrom) {
    throw forbidden("This quiz is not open yet.");
  }
  if (quiz.availableUntil && now > quiz.availableUntil) {
    throw forbidden("This quiz is no longer available.");
  }

  const priorAttempts = await repository.countAttempts(quizId, actor.id);
  if (quiz.maxAttempts !== null && priorAttempts >= quiz.maxAttempts) {
    throw forbidden("You have reached the maximum number of attempts for this quiz.");
  }

  const allQuestions = await repository.listQuizQuestions(quizId);
  if (allQuestions.length === 0) {
    throw badRequest("This quiz has no questions.");
  }

  // Question pool + order (two independent concerns):
  //   1. Pool selection: when questionPoolSize is set and smaller than the bank,
  //      draw a RANDOM subset of that size. This is independent of
  //      randomizeQuestions so a pool is a genuine random draw for every student
  //      even when display order is not randomized (otherwise a fixed prefix
  //      would serve the same subset to everyone, defeating the pool).
  //   2. Display order: shuffle the chosen questions only when randomizeQuestions
  //      is on; otherwise keep them in authored position order.
  // The resulting order is snapshotted onto the attempt so submit scores exactly
  // these questions.
  const pooled =
    quiz.questionPoolSize !== null && quiz.questionPoolSize < allQuestions.length
      ? shuffle(allQuestions).slice(0, quiz.questionPoolSize)
      : allQuestions;
  const orderedPool = quiz.questionPoolSize !== null ? [...pooled] : pooled;
  const ordered = quiz.randomizeQuestions
    ? shuffle(orderedPool)
    : [...orderedPool].sort((a, b) => a.position - b.position);

  const expiresAt = quiz.timeLimitSeconds
    ? new Date(now.getTime() + quiz.timeLimitSeconds * 1000)
    : null;

  const attempt = await repository.createAttempt({
    attemptNumber: priorAttempts + 1,
    expiresAt,
    questionOrder: ordered.map((question) => question.id),
    quizId,
    studentId: actor.id,
  });

  await repository.recordAuditLog({
    action: "attempt.start",
    actorId: actor.id,
    ipAddress: context.ipAddress,
    targetId: attempt.id,
    targetType: "quiz-attempt",
    userAgent: context.userAgent,
  });

  // NOTE on randomizeAnswers ordering (review issue 7): the shuffled option
  // order below is NOT persisted on the attempt. This is safe because answers
  // are keyed by option id (not by presented position), so scoring is order
  // independent, AND an attempt is served exactly once — startAttempt is the
  // only serve path and there is no re-fetch route that would reshuffle a live
  // attempt. If a live-quiz re-fetch is ever added, snapshot the presented order
  // alongside questionOrder at that point.
  return {
    attemptId: attempt.id,
    expiresAt: attempt.expiresAt ? attempt.expiresAt.toISOString() : null,
    questions: ordered.map((question) => ({
      id: question.id,
      imageOptions:
        question.type === "IMAGE_CHOICE"
          ? publicImageOptions(question.definition, quiz.randomizeAnswers)
          : null,
      options: publicOptions(question.definition, quiz.randomizeAnswers),
      points: question.points,
      position: question.position,
      prompt: question.prompt,
      type: question.type,
    })),
    quizId,
    startedAt: attempt.startedAt.toISOString(),
    timeLimitSeconds: quiz.timeLimitSeconds,
    title: quiz.title,
  };
}

/**
 * Submits an attempt. Confirms the attempt belongs to the student and is
 * IN_PROGRESS and not past expiresAt (else it is marked EXPIRED and rejected),
 * scores every served question SERVER-SIDE via the engine (any client-provided
 * score is impossible — the input carries only raw answers), persists the
 * answers + attempt totals, and marks the attempt SUBMITTED.
 */
export async function submitAttempt(
  attemptId: string,
  input: SubmitAttemptInput,
  actor: AuthenticatedUser,
  context: RequestContext,
): Promise<AttemptResultDto> {
  const attempt = await repository.findAttemptById(attemptId);
  if (!attempt) {
    throw notFound("Attempt not found.");
  }
  if (attempt.studentId !== actor.id) {
    throw forbidden("This attempt does not belong to you.");
  }
  if (attempt.status !== "IN_PROGRESS") {
    throw conflict("This attempt has already been submitted.");
  }

  const now = new Date();
  if (attempt.expiresAt && now > attempt.expiresAt) {
    await repository.markAttemptExpired(attemptId);
    throw forbidden("The time limit for this attempt has passed.");
  }

  const quiz = await repository.findQuizById(attempt.quizId);
  if (!quiz) {
    throw notFound("Quiz not found.");
  }

  const questions = await repository.listQuizQuestions(attempt.quizId);
  // Only the questions snapshotted onto the attempt are scored (respects pool).
  const servedIds = new Set(attempt.questionOrder);
  const servedQuestions = questions.filter((question) => servedIds.has(question.id));

  const answers: repository.AttemptAnswerInput[] = [];
  // The running score is accumulated from UNROUNDED per-question awards so
  // fractional partial credit survives aggregation (see the comment on the
  // answered branch below). Only the final attempt total is rounded once.
  let rawScore = 0;
  let maxScore = 0;

  for (const question of servedQuestions) {
    // An ungraded type (POLL / RATING) never contributes to the graded maximum,
    // whether the student answered it or skipped it. We consult the engine's
    // public `graded` flag rather than hardcoding type names so a newly added
    // ungraded type is handled without touching the service.
    const graded = getHandler(question.type).graded;

    const rawAnswer = input.answers[question.id];
    if (rawAnswer === undefined) {
      // An unanswered served question is recorded as a zero-scoring answer. It
      // contributes to maxScore ONLY when the type is graded, so a skipped
      // ungraded question does not inflate the passing-score denominator — this
      // mirrors the answered path, where the engine returns scored=false for
      // ungraded types and they are likewise excluded from maxScore.
      answers.push({
        isCorrect: graded ? false : null,
        pointsAwarded: graded ? 0 : null,
        pointsPossible: graded ? question.points : null,
        quizQuestionId: question.id,
        response: {},
        scored: graded,
      });
      if (graded) {
        maxScore += question.points;
      }
      continue;
    }

    let result;
    try {
      result = scoreAnswer(question.type, rawAnswer, question.definition);
    } catch (error) {
      mapEngineError(error);
    }

    // Points authority: the QuizQuestion.points COLUMN is the single source of
    // truth for how much a question is worth. It is what the student saw on the
    // served DTO and what an unanswered question is scored against, so answered
    // questions must use it too. The engine computes a correctness fraction from
    // the definition's own `points`; we rescale that fraction onto the column
    // value so answered / unanswered / served are always consistent even if the
    // definition's embedded points disagree with the column.
    //
    // Partial credit: the fraction is genuinely fractional for MULTIPLE_SELECT /
    // MATCHING / ORDERING / FILL_IN_THE_BLANK, so `column * fraction` must NOT be
    // rounded per question — with the default 1-point column that would collapse
    // every partial score to 0 or 1 (and round 0.5 up to full marks). We keep the
    // unrounded award in the running total (`rawScore`) and round only the final
    // attempt total. QuizAnswer.pointsAwarded is an integer column, so the
    // PERSISTED per-answer value is rounded for display; the authoritative attempt
    // score is derived from the unrounded sum so partial credit is preserved.
    const pointsPossible = result.scored ? question.points : null;
    const fraction =
      result.scored && result.pointsPossible > 0 ? result.pointsAwarded / result.pointsPossible : 0;
    const rawAwarded = result.scored ? question.points * fraction : 0;
    const pointsAwarded = result.scored ? Math.round(rawAwarded) : null;

    answers.push({
      isCorrect: result.scored ? result.isCorrect : null,
      pointsAwarded,
      pointsPossible,
      quizQuestionId: question.id,
      response: rawAnswer as repository.AttemptAnswerInput["response"],
      scored: result.scored,
    });

    if (result.scored) {
      rawScore += rawAwarded;
      maxScore += question.points;
    }
  }

  // Round the aggregate ONCE so partial credit is preserved through the sum but
  // the persisted attempt score stays an integer.
  const score = Math.round(rawScore);

  // passingScore is a percentage of the graded maximum. When there is nothing
  // graded (e.g. a poll-only quiz) or no passing score is set, passed is null.
  // The percentage is computed from the unrounded score so the pass/fail
  // decision reflects the true partial-credit total, not integer-rounding drift.
  const scorePercent = maxScore > 0 ? (rawScore / maxScore) * 100 : null;
  const passed =
    quiz.passingScore !== null && scorePercent !== null ? scorePercent >= quiz.passingScore : null;

  const finalized = await repository.finalizeAttempt({
    answers,
    attemptId,
    maxScore,
    passed,
    score,
  });

  await repository.recordAuditLog({
    action: "attempt.submit",
    actorId: actor.id,
    ipAddress: context.ipAddress,
    targetId: attemptId,
    targetType: "quiz-attempt",
    userAgent: context.userAgent,
  });

  // Emit gamification events for this completion. The gamification engine owns
  // all XP calculation server-side; the attempt id is the idempotency key so a
  // resubmit or replay never double-rewards. Emission is best-effort: a
  // gamification failure must never fail an otherwise-successful submission.
  await emitQuizGamification(actor.id, attemptId, scorePercent);

  return buildResultDto(finalized, quiz, servedQuestions, answers);
}

/**
 * Best-effort gamification emission for a completed quiz attempt. Always emits
 * QUIZ_COMPLETED; additionally emits PERFECT_SCORE when the graded percentage is
 * 100. Both use the attempt id as the idempotency source so replays are safe.
 */
async function emitQuizGamification(
  userId: string,
  attemptId: string,
  scorePercent: number | null,
): Promise<void> {
  try {
    await recordGamificationEvent(userId, "QUIZ_COMPLETED", attemptId, {
      value: scorePercent ?? undefined,
    });
    if (scorePercent !== null && scorePercent >= 100) {
      await recordGamificationEvent(userId, "PERFECT_SCORE", attemptId, { value: scorePercent });
    }
  } catch {
    // Swallow: gamification is a downstream reward side effect, not part of the
    // quiz submission contract.
  }
}

/** Returns an attempt's result, honoring the reveal settings of the quiz. */
export async function getAttemptResult(
  attemptId: string,
  actor: AuthenticatedUser,
): Promise<AttemptResultDto> {
  const attempt = await repository.findAttemptById(attemptId);
  if (!attempt) {
    throw notFound("Attempt not found.");
  }

  const quiz = await repository.findQuizById(attempt.quizId);
  if (!quiz) {
    throw notFound("Quiz not found.");
  }

  // The owning student and the quiz's teacher may read the result.
  const isOwnerStudent = attempt.studentId === actor.id;
  const isQuizTeacher = quiz.teacherId === actor.id;
  if (!isOwnerStudent && !isQuizTeacher) {
    throw forbidden("You may not view this attempt.");
  }

  if (attempt.status === "IN_PROGRESS") {
    throw badRequest("This attempt has not been submitted yet.");
  }

  const questions = await repository.listQuizQuestions(attempt.quizId);
  const answers = await repository.listAnswersForAttempt(attemptId);
  // Teachers always see keys; students see them only when the setting allows.
  return buildResultDto(attempt, quiz, questions, answers, isQuizTeacher);
}

// --- Result assembly ----------------------------------------------------

interface ResultAnswerLike {
  readonly isCorrect: boolean | null;
  readonly pointsAwarded: number | null;
  readonly pointsPossible: number | null;
  readonly quizQuestionId: string;
  readonly scored: boolean;
}

function buildResultDto(
  attempt: repository.QuizAttemptRecord,
  quiz: repository.QuizRecord,
  questions: readonly repository.QuizQuestionRecord[],
  answers: readonly ResultAnswerLike[],
  revealAll = false,
): AttemptResultDto {
  const questionById = new Map(questions.map((question) => [question.id, question]));
  const revealExplanation = revealAll || quiz.showExplanation;
  const revealCorrectAnswer = revealAll || quiz.showCorrectAnswer;

  const questionResults: AttemptQuestionResultDto[] = answers.map((answer) => {
    const question = questionById.get(answer.quizQuestionId);
    return {
      correctAnswer: revealCorrectAnswer && question ? question.definition : null,
      explanation: revealExplanation && question ? explanationOf(question.definition) : null,
      isCorrect: answer.isCorrect,
      pointsAwarded: answer.pointsAwarded,
      pointsPossible: answer.pointsPossible,
      prompt: question ? question.prompt : "",
      quizQuestionId: answer.quizQuestionId,
      scored: answer.scored,
      type: question ? question.type : "",
    };
  });

  const scorePercent =
    attempt.maxScore && attempt.maxScore > 0 && attempt.score !== null
      ? (attempt.score / attempt.maxScore) * 100
      : null;

  return {
    attemptId: attempt.id,
    expired: attempt.status === "EXPIRED",
    maxScore: attempt.maxScore,
    passed: attempt.passed,
    questions: questionResults,
    score: attempt.score,
    scorePercent,
    status: attempt.status,
    submittedAt: attempt.submittedAt ? attempt.submittedAt.toISOString() : null,
  };
}

/**
 * Validates + normalizes a teacher-authored definition through the engine's
 * handler for the type. Returns the normalized definition. Throws EngineError on
 * invalid authoring (mapped to an AppError by the caller). This is the single
 * source of truth for authoring rules — the service never duplicates them.
 */
function validateDefinition(type: QuestionType, definition: unknown): unknown {
  return getHandler(type).validateAuthoring(definition);
}
