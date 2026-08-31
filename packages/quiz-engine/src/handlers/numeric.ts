/**
 * NUMERIC: the student supplies a number that must fall within a tolerance of
 * the target value. Scoring is all-or-nothing.
 *
 * Tolerance semantics: the definition may specify `tolerance` (an absolute
 * value, default 0) and `toleranceType` ("ABSOLUTE" | "RELATIVE", default
 * "ABSOLUTE"). For ABSOLUTE, the answer is correct iff
 * |value - target| <= tolerance. For RELATIVE, the allowed window is
 * |value - target| <= tolerance * |target| (a fractional tolerance, e.g. 0.05
 * for 5%). The comparison uses <= so the tolerance boundary counts as correct.
 */
import { EngineError } from "../errors";
import type { QuestionTypeHandler, ScoreResult } from "../types";
import { asAuthoringRecord, asRecord, readPoints } from "./shared";

export type NumericToleranceType = "ABSOLUTE" | "RELATIVE";

export interface NumericDefinition {
  readonly points: number;
  readonly target: number;
  readonly tolerance: number;
  readonly toleranceType: NumericToleranceType;
}

export interface NumericAnswer {
  readonly value: number;
}

function readFiniteNumber(
  record: Record<string, unknown>,
  key: string,
  code: "INVALID_ANSWER" | "INVALID_AUTHORING",
): number {
  const raw = record[key];
  if (typeof raw !== "number" || !Number.isFinite(raw)) {
    throw new EngineError(code, `${key} must be a finite number.`);
  }
  return raw;
}

export const numericHandler: QuestionTypeHandler<NumericDefinition, NumericAnswer> = {
  graded: true,
  type: "NUMERIC",

  score(answer, definition): ScoreResult {
    const window =
      definition.toleranceType === "RELATIVE"
        ? definition.tolerance * Math.abs(definition.target)
        : definition.tolerance;
    const isCorrect = Math.abs(answer.value - definition.target) <= window;
    return {
      isCorrect,
      pointsAwarded: isCorrect ? definition.points : 0,
      pointsPossible: definition.points,
      scored: true,
    };
  },

  normalizeAnswer(rawAnswer): NumericAnswer {
    const record = asRecord(rawAnswer, "numeric answer");
    return { value: readFiniteNumber(record, "value", "INVALID_ANSWER") };
  },

  validateAuthoring(payload): NumericDefinition {
    const record = asAuthoringRecord(payload, "numeric authoring");
    const target = readFiniteNumber(record, "target", "INVALID_AUTHORING");

    const rawTolerance = record["tolerance"];
    let tolerance = 0;
    if (rawTolerance !== undefined) {
      if (typeof rawTolerance !== "number" || !Number.isFinite(rawTolerance) || rawTolerance < 0) {
        throw new EngineError(
          "INVALID_AUTHORING",
          "tolerance must be a non-negative finite number.",
        );
      }
      tolerance = rawTolerance;
    }

    const rawType = record["toleranceType"];
    let toleranceType: NumericToleranceType = "ABSOLUTE";
    if (rawType !== undefined) {
      if (rawType !== "ABSOLUTE" && rawType !== "RELATIVE") {
        throw new EngineError("INVALID_AUTHORING", "toleranceType must be ABSOLUTE or RELATIVE.");
      }
      toleranceType = rawType;
    }

    return { points: readPoints(record), target, tolerance, toleranceType };
  },
};
