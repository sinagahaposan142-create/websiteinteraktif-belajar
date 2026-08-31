/**
 * MATCHING: a set of left items, each of which must be matched to a right item.
 * The definition stores the correct left->right mapping. The student supplies a
 * left->right mapping of their own.
 *
 * Partial-credit policy (when options.allowPartialCredit !== false):
 *   fraction = (# left items matched to the correct right) / (# left items)
 *   pointsAwarded = points * fraction
 * When partial credit is disabled, scoring is all-or-nothing. isCorrect is true
 * only when every pair is correct.
 *
 * The answer may omit some left items (treated as unmatched / incorrect) but may
 * not reference unknown left ids.
 */
import { EngineError } from "../errors";
import type { QuestionTypeHandler, ScoreResult } from "../types";
import { asAuthoringRecord, asRecord, readPoints } from "./shared";

export interface MatchingDefinition {
  /** Correct mapping: left item id -> right item id. */
  readonly correctPairs: Readonly<Record<string, string>>;
  readonly points: number;
}

export interface MatchingAnswer {
  /** Student mapping: left item id -> right item id. */
  readonly pairs: Readonly<Record<string, string>>;
}

function readStringMap(
  value: unknown,
  context: string,
  code: "INVALID_ANSWER" | "INVALID_AUTHORING",
): Record<string, string> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new EngineError(code, `${context}: expected an object map.`);
  }
  const result: Record<string, string> = {};
  for (const [key, entry] of Object.entries(value)) {
    if (typeof entry !== "string" || entry.length === 0) {
      throw new EngineError(code, `${context}: values must be non-empty strings.`);
    }
    result[key] = entry;
  }
  return result;
}

export const matchingHandler: QuestionTypeHandler<MatchingDefinition, MatchingAnswer> = {
  graded: true,
  type: "MATCHING",

  score(answer, definition, options): ScoreResult {
    const leftIds = Object.keys(definition.correctPairs);
    let correctCount = 0;
    for (const leftId of leftIds) {
      if (answer.pairs[leftId] === definition.correctPairs[leftId]) {
        correctCount += 1;
      }
    }
    const isCorrect = correctCount === leftIds.length;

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
      pointsAwarded: definition.points * (correctCount / leftIds.length),
      pointsPossible: definition.points,
      scored: true,
    };
  },

  normalizeAnswer(rawAnswer, definition): MatchingAnswer {
    const record = asRecord(rawAnswer, "matching answer");
    const pairs = readStringMap(record["pairs"], "pairs", "INVALID_ANSWER");
    for (const leftId of Object.keys(pairs)) {
      if (!(leftId in definition.correctPairs)) {
        throw new EngineError("INVALID_ANSWER", `Unknown left item id: ${leftId}.`);
      }
    }
    return { pairs };
  },

  validateAuthoring(payload): MatchingDefinition {
    const record = asAuthoringRecord(payload, "matching authoring");
    const correctPairs = readStringMap(record["correctPairs"], "correctPairs", "INVALID_AUTHORING");
    if (Object.keys(correctPairs).length === 0) {
      throw new EngineError("INVALID_AUTHORING", "correctPairs must not be empty.");
    }
    return { correctPairs, points: readPoints(record) };
  },
};
