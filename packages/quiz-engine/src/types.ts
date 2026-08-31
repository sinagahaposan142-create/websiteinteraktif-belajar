/**
 * Core type contracts for the quiz engine.
 *
 * The engine is PURE TypeScript: no Prisma, no Next, no runtime deps. Every
 * question type implements a single common {@link QuestionTypeHandler}
 * interface, and the scoring driver dispatches through a registry keyed by
 * {@link QuestionType}. Adding a new question type therefore requires ONLY:
 *   1. implementing a handler that conforms to QuestionTypeHandler, and
 *   2. registering it in the registry.
 * No change to the scoring driver is ever needed.
 */

/**
 * The 11 supported question types.
 *
 * IMPORTANT: the order and exact spelling of these values are load-bearing.
 * FEAT-003 introduces a Prisma enum `QuestionType` with these identical values,
 * so the engine and database stay aligned. Do not rename or reorder.
 */
export type QuestionType =
  | "MULTIPLE_CHOICE"
  | "MULTIPLE_SELECT"
  | "TRUE_FALSE"
  | "SHORT_ANSWER"
  | "FILL_IN_THE_BLANK"
  | "MATCHING"
  | "ORDERING"
  | "NUMERIC"
  | "IMAGE_CHOICE"
  | "POLL"
  | "RATING";

/**
 * Ordered list of the 11 question types. Useful for iteration / validation and
 * kept in sync with the {@link QuestionType} union above.
 */
export const QUESTION_TYPES: readonly QuestionType[] = [
  "MULTIPLE_CHOICE",
  "MULTIPLE_SELECT",
  "TRUE_FALSE",
  "SHORT_ANSWER",
  "FILL_IN_THE_BLANK",
  "MATCHING",
  "ORDERING",
  "NUMERIC",
  "IMAGE_CHOICE",
  "POLL",
  "RATING",
];

/**
 * Result of scoring a single answer.
 *
 * - `pointsAwarded`  — points the student earned (0..pointsPossible).
 * - `pointsPossible` — maximum points the question is worth.
 * - `isCorrect`      — whether the answer is fully correct. For ungraded types
 *                      this is always false (there is no notion of correctness).
 * - `scored`         — false for ungraded types (POLL, RATING): the answer is
 *                      recorded but contributes nothing to the score.
 */
export interface ScoreResult {
  readonly isCorrect: boolean;
  readonly pointsAwarded: number;
  readonly pointsPossible: number;
  readonly scored: boolean;
}

/**
 * Options passed to a handler's `score` method. Kept minimal and generic so
 * individual handlers can read what they need without a hard contract.
 */
export interface ScoreOptions {
  /**
   * Whether partial credit is allowed. Defaults to true. When false, handlers
   * that normally award partial credit must award all-or-nothing instead.
   */
  readonly allowPartialCredit?: boolean;
}

/**
 * The strategy interface every question type implements.
 *
 * @typeParam TAuthoring - normalized authoring definition for the type.
 * @typeParam TAnswer    - normalized student answer for the type.
 */
export interface QuestionTypeHandler<TAuthoring = unknown, TAnswer = unknown> {
  /** Discriminant identifying which type this handler serves. */
  readonly type: QuestionType;

  /**
   * Whether answers of this type contribute to the score. POLL and RATING are
   * ungraded (graded=false): they still normalize/record an answer but always
   * return scored=false / 0 points.
   */
  readonly graded: boolean;

  /**
   * Validate and normalize a teacher-authored payload into a canonical
   * definition. Throws {@link EngineError} with code INVALID_AUTHORING when the
   * payload is malformed.
   */
  validateAuthoring(payload: unknown): TAuthoring;

  /**
   * Validate and normalize a raw student answer against a definition. Throws
   * {@link EngineError} with code INVALID_ANSWER when the answer is malformed.
   */
  normalizeAnswer(rawAnswer: unknown, definition: TAuthoring): TAnswer;

  /**
   * Score a normalized answer against a definition. Must never trust any
   * client-supplied score; the points are computed entirely from the answer and
   * definition here on the server.
   */
  score(answer: TAnswer, definition: TAuthoring, options?: ScoreOptions): ScoreResult;
}

/** A single graded/ungraded question fed to {@link scoreAttempt}. */
export interface AttemptQuestion {
  readonly definition: unknown;
  readonly questionType: QuestionType;
  readonly rawAnswer: unknown;
}

/** Per-question outcome produced by {@link scoreAttempt}. */
export interface AttemptQuestionResult extends ScoreResult {
  readonly questionType: QuestionType;
}

/** Aggregate result of scoring a full attempt. */
export interface AttemptResult {
  /** Per-question results, in the same order as the input questions. */
  readonly questions: readonly AttemptQuestionResult[];
  /** Sum of pointsAwarded across graded questions. */
  readonly totalAwarded: number;
  /** Sum of pointsPossible across graded questions. */
  readonly totalPossible: number;
}
