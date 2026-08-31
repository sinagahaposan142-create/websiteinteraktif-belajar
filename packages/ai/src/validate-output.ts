import { getHandler, type QuestionType } from "@belajargratis/quiz-engine";

import { AiError } from "./errors";
import { AI_GENERATABLE_TYPES, type GeneratedQuestion } from "./types";

/**
 * Validates a raw AI-generated question and produces a canonical quiz-engine
 * authoring definition. AI output is UNTRUSTED: this rejects malformed shapes
 * and, crucially, re-runs the question through the engine's own
 * `validateAuthoring`, so an accepted AI question is provably scorable by the
 * exact same rules as a hand-authored one. Throws {@link AiError}
 * INVALID_AI_OUTPUT on any problem.
 */

export interface ValidatedGeneratedQuestion {
  readonly definition: unknown;
  readonly difficulty: GeneratedQuestion["difficulty"];
  readonly explanation: string;
  readonly learningObjective: string;
  readonly points: number;
  readonly prompt: string;
  readonly type: QuestionType;
}

function invalid(message: string): AiError {
  return new AiError("INVALID_AI_OUTPUT", message);
}

function assertNonEmptyString(value: unknown, field: string): string {
  if (typeof value !== "string" || value.trim().length === 0) {
    throw invalid(`AI output field "${field}" must be a non-empty string.`);
  }
  return value.trim();
}

/**
 * Builds the engine authoring definition for a generated question, matching the
 * per-type definition shapes the handlers expect.
 */
function toAuthoringDefinition(question: GeneratedQuestion): unknown {
  const points =
    Number.isFinite(question.points) && question.points > 0 ? Math.floor(question.points) : 1;

  switch (question.type) {
    case "MULTIPLE_CHOICE":
    case "IMAGE_CHOICE": {
      const optionIds = (question.options ?? []).map((option) => option.id);
      const correctOptionId = (question.correctOptionIds ?? [])[0];
      if (correctOptionId === undefined) {
        throw invalid("A single-answer choice question needs one correct option.");
      }
      return { correctOptionId, optionIds, points };
    }
    case "MULTIPLE_SELECT": {
      const optionIds = (question.options ?? []).map((option) => option.id);
      return { correctOptionIds: question.correctOptionIds ?? [], optionIds, points };
    }
    case "TRUE_FALSE": {
      const raw = (question.correctOptionIds ?? [])[0];
      if (raw !== "true" && raw !== "false") {
        throw invalid('TRUE_FALSE correct answer must be "true" or "false".');
      }
      return { correctValue: raw === "true", points };
    }
    case "SHORT_ANSWER": {
      const acceptableAnswers = question.acceptedAnswers ?? [];
      if (acceptableAnswers.length === 0) {
        throw invalid("A text question needs at least one accepted answer.");
      }
      return { acceptableAnswers, points };
    }
    case "NUMERIC": {
      const raw = (question.acceptedAnswers ?? [])[0];
      const value = raw === undefined ? Number.NaN : Number(raw);
      if (!Number.isFinite(value)) {
        throw invalid("A NUMERIC question needs a finite numeric answer.");
      }
      return { points, target: value, tolerance: 0, toleranceType: "ABSOLUTE" };
    }
    default:
      throw invalid(`AI generation does not support question type "${question.type}".`);
  }
}

export function validateGeneratedQuestion(raw: unknown): ValidatedGeneratedQuestion {
  if (typeof raw !== "object" || raw === null) {
    throw invalid("A generated question must be an object.");
  }
  const question = raw as GeneratedQuestion;

  if (!AI_GENERATABLE_TYPES.includes(question.type)) {
    throw invalid(`Unsupported generated question type: ${String(question.type)}.`);
  }
  const prompt = assertNonEmptyString(question.prompt, "prompt");
  const explanation = assertNonEmptyString(question.explanation, "explanation");
  const learningObjective = assertNonEmptyString(question.learningObjective, "learningObjective");
  if (!["EASY", "MEDIUM", "HARD"].includes(question.difficulty)) {
    throw invalid("difficulty must be EASY, MEDIUM, or HARD.");
  }

  const rawDefinition = toAuthoringDefinition(question);

  // Final gate: the engine's own validator normalizes and rejects anything it
  // cannot score. This is what makes "AI output must be validated" real.
  let definition: unknown;
  try {
    definition = getHandler(question.type).validateAuthoring(rawDefinition);
  } catch {
    throw invalid(`Generated ${question.type} question failed engine validation.`);
  }

  return {
    definition,
    difficulty: question.difficulty,
    explanation,
    learningObjective,
    points:
      Number.isFinite(question.points) && question.points > 0 ? Math.floor(question.points) : 1,
    prompt,
    type: question.type,
  };
}

export function validateGeneratedQuestions(
  questions: readonly unknown[],
): ValidatedGeneratedQuestion[] {
  if (questions.length === 0) {
    throw invalid("The AI returned no questions.");
  }
  return questions.map((question) => validateGeneratedQuestion(question));
}
