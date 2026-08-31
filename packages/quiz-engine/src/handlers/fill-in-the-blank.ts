/**
 * FILL_IN_THE_BLANK: an ordered list of blanks, each with its own list of
 * acceptable answers. The student supplies one text value per blank.
 *
 * Normalization: every blank's acceptable answers and the student's text per
 * blank are normalized (trim + collapse whitespace + lower-case).
 *
 * Partial-credit policy (when options.allowPartialCredit !== false):
 *   fraction = (# blanks answered correctly) / (# blanks)
 *   pointsAwarded = points * fraction
 * When partial credit is disabled, scoring is all-or-nothing (every blank must
 * be correct). isCorrect is true only when every blank is correct.
 *
 * The answer array must have exactly one entry per blank; a shorter/longer array
 * is rejected by normalizeAnswer.
 */
import { EngineError } from "../errors";
import type { QuestionTypeHandler, ScoreResult } from "../types";
import { asAuthoringRecord, asRecord, normalizeText, readPoints, readStringArray } from "./shared";

export interface FillInTheBlankDefinition {
  /** For each blank, the list of pre-normalized acceptable answers. */
  readonly blanks: readonly (readonly string[])[];
  readonly points: number;
}

export interface FillInTheBlankAnswer {
  /** One normalized value per blank, in order. */
  readonly values: readonly string[];
}

export const fillInTheBlankHandler: QuestionTypeHandler<
  FillInTheBlankDefinition,
  FillInTheBlankAnswer
> = {
  graded: true,
  type: "FILL_IN_THE_BLANK",

  score(answer, definition, options): ScoreResult {
    let correctCount = 0;
    definition.blanks.forEach((acceptable, index) => {
      const value = answer.values[index];
      if (value !== undefined && acceptable.includes(value)) {
        correctCount += 1;
      }
    });

    const total = definition.blanks.length;
    const isCorrect = correctCount === total;

    if (options?.allowPartialCredit === false) {
      return {
        isCorrect,
        pointsAwarded: isCorrect ? definition.points : 0,
        pointsPossible: definition.points,
        scored: true,
      };
    }

    return {
      isCorrect,
      pointsAwarded: definition.points * (correctCount / total),
      pointsPossible: definition.points,
      scored: true,
    };
  },

  normalizeAnswer(rawAnswer, definition): FillInTheBlankAnswer {
    const record = asRecord(rawAnswer, "fill in the blank answer");
    const raw = readStringArray(record["values"], "values", "INVALID_ANSWER");
    if (raw.length !== definition.blanks.length) {
      throw new EngineError(
        "INVALID_ANSWER",
        `Expected ${definition.blanks.length} values, received ${raw.length}.`,
      );
    }
    return { values: raw.map(normalizeText) };
  },

  validateAuthoring(payload): FillInTheBlankDefinition {
    const record = asAuthoringRecord(payload, "fill in the blank authoring");
    const rawBlanks = record["blanks"];
    if (!Array.isArray(rawBlanks) || rawBlanks.length === 0) {
      throw new EngineError("INVALID_AUTHORING", "blanks must be a non-empty array.");
    }
    const blanks = rawBlanks.map((entry, index) => {
      const accepted = readStringArray(entry, `blanks[${index}]`, "INVALID_AUTHORING");
      const normalized = [...new Set(accepted.map(normalizeText).filter((v) => v.length > 0))];
      if (normalized.length === 0) {
        throw new EngineError(
          "INVALID_AUTHORING",
          `blanks[${index}] must contain at least one acceptable answer.`,
        );
      }
      return normalized;
    });
    return { blanks, points: readPoints(record) };
  },
};
