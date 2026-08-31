/**
 * Live scoring.
 *
 * Correctness is delegated to the pure @belajargratis/quiz-engine so the live
 * game reuses the exact same authoritative scoring rules as the asynchronous
 * quiz-taking flow — there is no second, divergent implementation of "is this
 * answer right". The engine returns a correctness fraction; the live layer then
 * applies an optional, SERVER-COMPUTED speed bonus derived from how quickly the
 * player answered against the server clock.
 *
 * A client-supplied score is never an input here: the only client-provided value
 * is the raw answer, exactly as in Phase 6.
 */
import { EngineError, scoreAnswer } from "@belajargratis/quiz-engine";

import type { LiveQuestion } from "./types";

export interface LiveScoreOptions {
  /**
   * Whether a faster correct answer earns more points. Default true. When false,
   * every correct answer earns full `question.points * fraction` regardless of
   * speed.
   */
  readonly speedBonus?: boolean;
  /**
   * Fraction of the points that is guaranteed for a correct answer even at the
   * very last instant. The remaining (1 - floor) is awarded on a linear speed
   * curve. Default 0.5 (answering instantly = full points, at the deadline =
   * half). Must be in [0, 1].
   */
  readonly speedFloor?: number;
}

export interface LiveScore {
  readonly correct: boolean;
  /** Correctness fraction from the engine, in [0, 1]. */
  readonly fraction: number;
  readonly pointsAwarded: number;
}

const DEFAULT_SPEED_FLOOR = 0.5;

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/**
 * Scores a single live answer.
 *
 * @param question   the server-held question (with its definition / answer key).
 * @param rawAnswer  the untrusted client answer payload.
 * @param elapsedMs  time between the question opening and this answer, measured
 *                   on the SERVER clock. Answers past the deadline are scored by
 *                   the caller as zero (see {@link LiveSession}); this function
 *                   assumes elapsedMs is within the window.
 * @returns the awarded points (integer) and whether the answer was fully correct.
 *
 * A malformed answer that the engine rejects scores zero rather than throwing,
 * so one bad client payload can never crash a live round.
 */
export function scoreLiveAnswer(
  question: LiveQuestion,
  rawAnswer: unknown,
  elapsedMs: number,
  options: LiveScoreOptions = {},
): LiveScore {
  let fraction = 0;
  let correct = false;
  try {
    const result = scoreAnswer(question.type, rawAnswer, question.definition);
    if (result.pointsPossible > 0) {
      fraction = clamp(result.pointsAwarded / result.pointsPossible, 0, 1);
    }
    correct = result.isCorrect;
  } catch (error) {
    if (error instanceof EngineError) {
      return { correct: false, fraction: 0, pointsAwarded: 0 };
    }
    throw error;
  }

  if (fraction <= 0) {
    return { correct, fraction: 0, pointsAwarded: 0 };
  }

  const speedBonus = options.speedBonus ?? true;
  const speedFloor = clamp(options.speedFloor ?? DEFAULT_SPEED_FLOOR, 0, 1);
  const timeLimitMs = Math.max(1, question.timeLimitSeconds * 1000);

  let speedFactor = 1;
  if (speedBonus) {
    const usedFraction = clamp(elapsedMs / timeLimitMs, 0, 1);
    speedFactor = speedFloor + (1 - speedFloor) * (1 - usedFraction);
  }

  const pointsAwarded = Math.round(question.points * fraction * speedFactor);
  return { correct, fraction, pointsAwarded };
}
