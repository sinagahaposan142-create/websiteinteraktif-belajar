/**
 * TRUE_FALSE: a single boolean answer. All-or-nothing scoring.
 */
import { EngineError } from "../errors";
import type { QuestionTypeHandler, ScoreResult } from "../types";
import { asAuthoringRecord, asRecord, readPoints } from "./shared";

export interface TrueFalseDefinition {
  readonly correctValue: boolean;
  readonly points: number;
}

export interface TrueFalseAnswer {
  readonly value: boolean;
}

export const trueFalseHandler: QuestionTypeHandler<TrueFalseDefinition, TrueFalseAnswer> = {
  graded: true,
  type: "TRUE_FALSE",

  score(answer, definition): ScoreResult {
    const isCorrect = answer.value === definition.correctValue;
    return {
      isCorrect,
      pointsAwarded: isCorrect ? definition.points : 0,
      pointsPossible: definition.points,
      scored: true,
    };
  },

  normalizeAnswer(rawAnswer): TrueFalseAnswer {
    const record = asRecord(rawAnswer, "true/false answer");
    const value = record["value"];
    if (typeof value !== "boolean") {
      throw new EngineError("INVALID_ANSWER", "value must be a boolean.");
    }
    return { value };
  },

  validateAuthoring(payload): TrueFalseDefinition {
    const record = asAuthoringRecord(payload, "true/false authoring");
    const correctValue = record["correctValue"];
    if (typeof correctValue !== "boolean") {
      throw new EngineError("INVALID_AUTHORING", "correctValue must be a boolean.");
    }
    return { correctValue, points: readPoints(record) };
  },
};
