/**
 * Small pure helpers shared across handlers. Kept dependency-free.
 */
import { EngineError } from "../errors";

/** Narrows an unknown value to a plain object (record) or throws INVALID_ANSWER. */
export function asRecord(value: unknown, context: string): Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new EngineError("INVALID_ANSWER", `${context}: expected an object.`);
  }
  return value as Record<string, unknown>;
}

/** Narrows an unknown value to a plain object for authoring or throws INVALID_AUTHORING. */
export function asAuthoringRecord(value: unknown, context: string): Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new EngineError("INVALID_AUTHORING", `${context}: expected an object.`);
  }
  return value as Record<string, unknown>;
}

/** Clamps a number into the inclusive [min, max] range. */
export function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

/**
 * Canonical text normalization for text-based comparisons: trims outer
 * whitespace, collapses internal whitespace runs to a single space, and
 * lower-cases. Used by SHORT_ANSWER and FILL_IN_THE_BLANK so that "  Paris "
 * and "paris" match a canonical "Paris".
 */
export function normalizeText(value: string): string {
  return value.trim().replace(/\s+/g, " ").toLowerCase();
}

/** Reads a required positive `points` field from authoring, defaulting to 1. */
export function readPoints(record: Record<string, unknown>): number {
  const raw = record["points"];
  if (raw === undefined) {
    return 1;
  }
  if (typeof raw !== "number" || !Number.isFinite(raw) || raw <= 0) {
    throw new EngineError("INVALID_AUTHORING", "points must be a positive finite number.");
  }
  return raw;
}

/** Reads a required non-empty string field or throws INVALID_AUTHORING. */
export function readString(
  record: Record<string, unknown>,
  key: string,
  code: "INVALID_ANSWER" | "INVALID_AUTHORING",
): string {
  const raw = record[key];
  if (typeof raw !== "string" || raw.length === 0) {
    throw new EngineError(code, `${key} must be a non-empty string.`);
  }
  return raw;
}

/** Reads an array of non-empty strings or throws with the given code. */
export function readStringArray(
  value: unknown,
  context: string,
  code: "INVALID_ANSWER" | "INVALID_AUTHORING",
): string[] {
  if (!Array.isArray(value)) {
    throw new EngineError(code, `${context}: expected an array of strings.`);
  }
  return value.map((item) => {
    if (typeof item !== "string") {
      throw new EngineError(code, `${context}: expected an array of strings.`);
    }
    return item;
  });
}
