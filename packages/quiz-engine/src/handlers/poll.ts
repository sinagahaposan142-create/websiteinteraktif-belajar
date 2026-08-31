/**
 * POLL: an UNGRADED question. The student picks one of the offered options; the
 * choice is recorded for aggregation but contributes nothing to the score.
 *
 * The scoring contract is honored cleanly: score never throws and always returns
 * scored=false, isCorrect=false, and 0 points. There is no "correct" option.
 */
import { EngineError } from "../errors";
import type { QuestionTypeHandler, ScoreResult } from "../types";
import { asAuthoringRecord, asRecord, readString, readStringArray } from "./shared";

export interface PollDefinition {
  readonly optionIds: readonly string[];
}

export interface PollAnswer {
  readonly selectedOptionId: string;
}

export const pollHandler: QuestionTypeHandler<PollDefinition, PollAnswer> = {
  graded: false,
  type: "POLL",

  score(): ScoreResult {
    return { isCorrect: false, pointsAwarded: 0, pointsPossible: 0, scored: false };
  },

  normalizeAnswer(rawAnswer, definition): PollAnswer {
    const record = asRecord(rawAnswer, "poll answer");
    const selectedOptionId = readString(record, "selectedOptionId", "INVALID_ANSWER");
    if (!definition.optionIds.includes(selectedOptionId)) {
      throw new EngineError("INVALID_ANSWER", "selectedOptionId is not a known option.");
    }
    return { selectedOptionId };
  },

  validateAuthoring(payload): PollDefinition {
    const record = asAuthoringRecord(payload, "poll authoring");
    const optionIds = readStringArray(record["optionIds"], "optionIds", "INVALID_AUTHORING");
    if (optionIds.length < 2) {
      throw new EngineError("INVALID_AUTHORING", "optionIds must contain at least two options.");
    }
    return { optionIds };
  },
};
