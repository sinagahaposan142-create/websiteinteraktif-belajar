/**
 * RATING: an UNGRADED question. The student submits an integer rating within an
 * inclusive [min, max] range; the value is recorded for aggregation but
 * contributes nothing to the score.
 *
 * The scoring contract is honored cleanly: score never throws and always returns
 * scored=false, isCorrect=false, and 0 points. There is no "correct" rating.
 */
import { EngineError } from "../errors";
import type { QuestionTypeHandler, ScoreResult } from "../types";
import { asAuthoringRecord, asRecord } from "./shared";

export interface RatingDefinition {
  readonly max: number;
  readonly min: number;
}

export interface RatingAnswer {
  readonly value: number;
}

export const ratingHandler: QuestionTypeHandler<RatingDefinition, RatingAnswer> = {
  graded: false,
  type: "RATING",

  score(): ScoreResult {
    return { isCorrect: false, pointsAwarded: 0, pointsPossible: 0, scored: false };
  },

  normalizeAnswer(rawAnswer, definition): RatingAnswer {
    const record = asRecord(rawAnswer, "rating answer");
    const value = record["value"];
    if (typeof value !== "number" || !Number.isInteger(value)) {
      throw new EngineError("INVALID_ANSWER", "value must be an integer.");
    }
    if (value < definition.min || value > definition.max) {
      throw new EngineError(
        "INVALID_ANSWER",
        `value must be within [${definition.min}, ${definition.max}].`,
      );
    }
    return { value };
  },

  validateAuthoring(payload): RatingDefinition {
    const record = asAuthoringRecord(payload, "rating authoring");
    const min = record["min"];
    const max = record["max"];
    if (typeof min !== "number" || !Number.isInteger(min)) {
      throw new EngineError("INVALID_AUTHORING", "min must be an integer.");
    }
    if (typeof max !== "number" || !Number.isInteger(max)) {
      throw new EngineError("INVALID_AUTHORING", "max must be an integer.");
    }
    if (max <= min) {
      throw new EngineError("INVALID_AUTHORING", "max must be greater than min.");
    }
    return { max, min };
  },
};
