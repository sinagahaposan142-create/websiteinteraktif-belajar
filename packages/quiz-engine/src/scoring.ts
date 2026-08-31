/**
 * Scoring drivers.
 *
 * These functions are the single entry point the server service layer uses to
 * score answers. They dispatch through the {@link getHandler} registry lookup —
 * there is deliberately NO inline switch on the question type here, so new types
 * plug in via the registry without touching this driver.
 *
 * Scoring is always computed on the server from the definition; a client-supplied
 * score is never trusted or accepted as input.
 */
import { getHandler } from "./registry";
import type {
  AttemptQuestion,
  AttemptQuestionResult,
  AttemptResult,
  QuestionType,
  ScoreOptions,
  ScoreResult,
} from "./types";

/**
 * Validates + normalizes a raw answer and scores it against a definition for the
 * given question type. Throws EngineError (INVALID_ANSWER / INVALID_AUTHORING /
 * UNKNOWN_QUESTION_TYPE) if any step fails.
 */
export function scoreAnswer(
  questionType: QuestionType,
  rawAnswer: unknown,
  rawDefinition: unknown,
  options?: ScoreOptions,
): ScoreResult {
  const handler = getHandler(questionType);
  const definition = handler.validateAuthoring(rawDefinition);
  const answer = handler.normalizeAnswer(rawAnswer, definition);
  return handler.score(answer, definition, options);
}

/**
 * Scores a full attempt: a mix of graded and ungraded questions. Ungraded
 * questions (POLL, RATING) contribute scored=false results with 0 possible
 * points, so they do not affect the aggregate totals.
 *
 * Returns per-question results in input order plus the aggregate awarded/possible
 * totals across graded questions.
 */
export function scoreAttempt(
  questions: readonly AttemptQuestion[],
  options?: ScoreOptions,
): AttemptResult {
  const results: AttemptQuestionResult[] = [];
  let totalAwarded = 0;
  let totalPossible = 0;

  for (const question of questions) {
    const result = scoreAnswer(
      question.questionType,
      question.rawAnswer,
      question.definition,
      options,
    );
    results.push({ ...result, questionType: question.questionType });
    if (result.scored) {
      totalAwarded += result.pointsAwarded;
      totalPossible += result.pointsPossible;
    }
  }

  return { questions: results, totalAwarded, totalPossible };
}
