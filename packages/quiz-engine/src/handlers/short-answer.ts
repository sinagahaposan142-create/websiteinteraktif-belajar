/**
 * SHORT_ANSWER: a free-text answer matched against a list of acceptable answers.
 *
 * Normalization: both the student's text and each acceptable answer are passed
 * through normalizeText (trim + collapse whitespace + lower-case), so casing and
 * incidental whitespace do not matter. Scoring is all-or-nothing: full points if
 * the normalized student text matches any normalized acceptable answer.
 */
import { EngineError } from "../errors";
import type { QuestionTypeHandler, ScoreResult } from "../types";
import { asAuthoringRecord, asRecord, normalizeText, readPoints, readStringArray } from "./shared";

export interface ShortAnswerDefinition {
  /** Acceptable answers, stored pre-normalized for direct comparison. */
  readonly acceptableAnswers: readonly string[];
  readonly points: number;
}

export interface ShortAnswerAnswer {
  /** The normalized student text. */
  readonly text: string;
}

export const shortAnswerHandler: QuestionTypeHandler<ShortAnswerDefinition, ShortAnswerAnswer> = {
  graded: true,
  type: "SHORT_ANSWER",

  score(answer, definition): ScoreResult {
    const isCorrect = definition.acceptableAnswers.includes(answer.text);
    return {
      isCorrect,
      pointsAwarded: isCorrect ? definition.points : 0,
      pointsPossible: definition.points,
      scored: true,
    };
  },

  normalizeAnswer(rawAnswer): ShortAnswerAnswer {
    const record = asRecord(rawAnswer, "short answer");
    const text = record["text"];
    if (typeof text !== "string") {
      throw new EngineError("INVALID_ANSWER", "text must be a string.");
    }
    return { text: normalizeText(text) };
  },

  validateAuthoring(payload): ShortAnswerDefinition {
    const record = asAuthoringRecord(payload, "short answer authoring");
    const raw = readStringArray(
      record["acceptableAnswers"],
      "acceptableAnswers",
      "INVALID_AUTHORING",
    );
    const acceptableAnswers = [...new Set(raw.map(normalizeText).filter((v) => v.length > 0))];
    if (acceptableAnswers.length === 0) {
      throw new EngineError(
        "INVALID_AUTHORING",
        "acceptableAnswers must contain at least one value.",
      );
    }
    return { acceptableAnswers, points: readPoints(record) };
  },
};
