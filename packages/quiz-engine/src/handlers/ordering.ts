/**
 * ORDERING: the student arranges a set of item ids into a sequence. The
 * definition stores the correct ordered sequence.
 *
 * Partial-credit policy (when options.allowPartialCredit !== false):
 *   fraction = (# items placed in their correct position) / (# items)
 *   pointsAwarded = points * fraction
 * When partial credit is disabled, scoring is all-or-nothing (the whole sequence
 * must match). isCorrect is true only when the full sequence matches exactly.
 *
 * The student's answer must be a permutation of the exact set of item ids in the
 * definition (same length, same members); otherwise normalizeAnswer rejects it.
 */
import { EngineError } from "../errors";
import type { QuestionTypeHandler, ScoreResult } from "../types";
import { asAuthoringRecord, asRecord, readPoints, readStringArray } from "./shared";

export interface OrderingDefinition {
  /** The correct ordered sequence of item ids. */
  readonly correctOrder: readonly string[];
  readonly points: number;
}

export interface OrderingAnswer {
  /** The student's ordered sequence of item ids. */
  readonly order: readonly string[];
}

export const orderingHandler: QuestionTypeHandler<OrderingDefinition, OrderingAnswer> = {
  graded: true,
  type: "ORDERING",

  score(answer, definition, options): ScoreResult {
    let correctlyPlaced = 0;
    definition.correctOrder.forEach((id, index) => {
      if (answer.order[index] === id) {
        correctlyPlaced += 1;
      }
    });
    const total = definition.correctOrder.length;
    const isCorrect = correctlyPlaced === total;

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
      pointsAwarded: definition.points * (correctlyPlaced / total),
      pointsPossible: definition.points,
      scored: true,
    };
  },

  normalizeAnswer(rawAnswer, definition): OrderingAnswer {
    const record = asRecord(rawAnswer, "ordering answer");
    const order = readStringArray(record["order"], "order", "INVALID_ANSWER");
    if (order.length !== definition.correctOrder.length) {
      throw new EngineError(
        "INVALID_ANSWER",
        `Expected ${definition.correctOrder.length} items, received ${order.length}.`,
      );
    }
    const expected = new Set(definition.correctOrder);
    const seen = new Set<string>();
    for (const id of order) {
      if (!expected.has(id)) {
        throw new EngineError("INVALID_ANSWER", `Unknown item id: ${id}.`);
      }
      if (seen.has(id)) {
        throw new EngineError("INVALID_ANSWER", `Duplicate item id: ${id}.`);
      }
      seen.add(id);
    }
    return { order };
  },

  validateAuthoring(payload): OrderingDefinition {
    const record = asAuthoringRecord(payload, "ordering authoring");
    const correctOrder = readStringArray(
      record["correctOrder"],
      "correctOrder",
      "INVALID_AUTHORING",
    );
    if (correctOrder.length < 2) {
      throw new EngineError("INVALID_AUTHORING", "correctOrder must contain at least two items.");
    }
    if (new Set(correctOrder).size !== correctOrder.length) {
      throw new EngineError("INVALID_AUTHORING", "correctOrder must not contain duplicate ids.");
    }
    return { correctOrder, points: readPoints(record) };
  },
};
