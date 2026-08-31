/**
 * MULTIPLE_CHOICE: exactly one correct option id among a list of options.
 *
 * Scoring: all-or-nothing. The student earns full points iff their selected
 * option id equals the single correct option id; otherwise zero.
 */
import { EngineError } from "../errors";
import type { QuestionTypeHandler, ScoreResult } from "../types";
import { asAuthoringRecord, asRecord, readPoints, readString, readStringArray } from "./shared";

export interface MultipleChoiceDefinition {
  readonly correctOptionId: string;
  readonly optionIds: readonly string[];
  readonly points: number;
}

export interface MultipleChoiceAnswer {
  readonly selectedOptionId: string;
}

export const multipleChoiceHandler: QuestionTypeHandler<
  MultipleChoiceDefinition,
  MultipleChoiceAnswer
> = {
  graded: true,
  type: "MULTIPLE_CHOICE",

  score(answer, definition): ScoreResult {
    const isCorrect = answer.selectedOptionId === definition.correctOptionId;
    return {
      isCorrect,
      pointsAwarded: isCorrect ? definition.points : 0,
      pointsPossible: definition.points,
      scored: true,
    };
  },

  normalizeAnswer(rawAnswer, definition): MultipleChoiceAnswer {
    const record = asRecord(rawAnswer, "multiple choice answer");
    const selectedOptionId = readString(record, "selectedOptionId", "INVALID_ANSWER");
    if (!definition.optionIds.includes(selectedOptionId)) {
      throw new EngineError("INVALID_ANSWER", "selectedOptionId is not a known option.");
    }
    return { selectedOptionId };
  },

  validateAuthoring(payload): MultipleChoiceDefinition {
    const record = asAuthoringRecord(payload, "multiple choice authoring");
    const optionIds = readStringArray(record["optionIds"], "optionIds", "INVALID_AUTHORING");
    if (optionIds.length < 2) {
      throw new EngineError("INVALID_AUTHORING", "optionIds must contain at least two options.");
    }
    const correctOptionId = readString(record, "correctOptionId", "INVALID_AUTHORING");
    if (!optionIds.includes(correctOptionId)) {
      throw new EngineError("INVALID_AUTHORING", "correctOptionId must be one of optionIds.");
    }
    return { correctOptionId, optionIds, points: readPoints(record) };
  },
};
