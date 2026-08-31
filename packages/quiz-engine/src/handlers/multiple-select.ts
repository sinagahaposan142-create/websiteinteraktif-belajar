/**
 * MULTIPLE_SELECT: a set of correct option ids; the student selects a subset.
 *
 * Partial-credit policy (when options.allowPartialCredit !== false):
 *   raw = (# correctly selected) - (# incorrectly selected)
 *   fraction = clamp(raw / correctCount, 0, 1)
 *   pointsAwarded = points * fraction
 * This rewards correct selections and penalizes wrong ones symmetrically, and is
 * floored at 0 so guessing everything cannot earn credit. isCorrect is true only
 * when the selected set exactly equals the correct set.
 *
 * When partial credit is disabled, scoring is all-or-nothing on exact set match.
 */
import { EngineError } from "../errors";
import type { QuestionTypeHandler, ScoreResult } from "../types";
import { asAuthoringRecord, asRecord, clamp, readPoints, readStringArray } from "./shared";

export interface MultipleSelectDefinition {
  readonly correctOptionIds: readonly string[];
  readonly optionIds: readonly string[];
  readonly points: number;
}

export interface MultipleSelectAnswer {
  readonly selectedOptionIds: readonly string[];
}

export const multipleSelectHandler: QuestionTypeHandler<
  MultipleSelectDefinition,
  MultipleSelectAnswer
> = {
  graded: true,
  type: "MULTIPLE_SELECT",

  score(answer, definition, options): ScoreResult {
    const correct = new Set(definition.correctOptionIds);
    const selected = new Set(answer.selectedOptionIds);

    let correctlySelected = 0;
    let incorrectlySelected = 0;
    for (const id of selected) {
      if (correct.has(id)) {
        correctlySelected += 1;
      } else {
        incorrectlySelected += 1;
      }
    }

    const isCorrect = selected.size === correct.size && correctlySelected === correct.size;

    if (options?.allowPartialCredit === false) {
      return {
        isCorrect,
        pointsAwarded: isCorrect ? definition.points : 0,
        pointsPossible: definition.points,
        scored: true,
      };
    }

    const fraction = clamp((correctlySelected - incorrectlySelected) / correct.size, 0, 1);
    return {
      isCorrect,
      pointsAwarded: definition.points * fraction,
      pointsPossible: definition.points,
      scored: true,
    };
  },

  normalizeAnswer(rawAnswer, definition): MultipleSelectAnswer {
    const record = asRecord(rawAnswer, "multiple select answer");
    const selectedOptionIds = readStringArray(
      record["selectedOptionIds"],
      "selectedOptionIds",
      "INVALID_ANSWER",
    );
    // De-duplicate to avoid inflating counts, and reject unknown option ids.
    const unique = [...new Set(selectedOptionIds)];
    for (const id of unique) {
      if (!definition.optionIds.includes(id)) {
        throw new EngineError("INVALID_ANSWER", `Unknown option id: ${id}.`);
      }
    }
    return { selectedOptionIds: unique };
  },

  validateAuthoring(payload): MultipleSelectDefinition {
    const record = asAuthoringRecord(payload, "multiple select authoring");
    const optionIds = readStringArray(record["optionIds"], "optionIds", "INVALID_AUTHORING");
    if (optionIds.length < 2) {
      throw new EngineError("INVALID_AUTHORING", "optionIds must contain at least two options.");
    }
    const correctOptionIds = [
      ...new Set(
        readStringArray(record["correctOptionIds"], "correctOptionIds", "INVALID_AUTHORING"),
      ),
    ];
    if (correctOptionIds.length === 0) {
      throw new EngineError("INVALID_AUTHORING", "correctOptionIds must not be empty.");
    }
    for (const id of correctOptionIds) {
      if (!optionIds.includes(id)) {
        throw new EngineError(
          "INVALID_AUTHORING",
          "correctOptionIds must be a subset of optionIds.",
        );
      }
    }
    return { correctOptionIds, optionIds, points: readPoints(record) };
  },
};
