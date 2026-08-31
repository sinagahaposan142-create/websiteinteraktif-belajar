/**
 * IMAGE_CHOICE: identical scoring shape to MULTIPLE_CHOICE (exactly one correct
 * option, all-or-nothing) but each option carries an image reference. The
 * engine only needs the option ids to score; the imageUrl per option is kept in
 * the definition so the presentation layer can render it, but it does not affect
 * scoring.
 */
import { EngineError } from "../errors";
import type { QuestionTypeHandler, ScoreResult } from "../types";
import { asAuthoringRecord, asRecord, readPoints, readString } from "./shared";

export interface ImageChoiceOption {
  readonly id: string;
  readonly imageUrl: string;
}

export interface ImageChoiceDefinition {
  readonly correctOptionId: string;
  readonly options: readonly ImageChoiceOption[];
  readonly points: number;
}

export interface ImageChoiceAnswer {
  readonly selectedOptionId: string;
}

function parseOptions(value: unknown): ImageChoiceOption[] {
  if (!Array.isArray(value)) {
    throw new EngineError("INVALID_AUTHORING", "options must be an array.");
  }
  return value.map((item) => {
    const record = asAuthoringRecord(item, "image choice option");
    return {
      id: readString(record, "id", "INVALID_AUTHORING"),
      imageUrl: readString(record, "imageUrl", "INVALID_AUTHORING"),
    };
  });
}

export const imageChoiceHandler: QuestionTypeHandler<ImageChoiceDefinition, ImageChoiceAnswer> = {
  graded: true,
  type: "IMAGE_CHOICE",

  score(answer, definition): ScoreResult {
    const isCorrect = answer.selectedOptionId === definition.correctOptionId;
    return {
      isCorrect,
      pointsAwarded: isCorrect ? definition.points : 0,
      pointsPossible: definition.points,
      scored: true,
    };
  },

  normalizeAnswer(rawAnswer, definition): ImageChoiceAnswer {
    const record = asRecord(rawAnswer, "image choice answer");
    const selectedOptionId = readString(record, "selectedOptionId", "INVALID_ANSWER");
    if (!definition.options.some((option) => option.id === selectedOptionId)) {
      throw new EngineError("INVALID_ANSWER", "selectedOptionId is not a known option.");
    }
    return { selectedOptionId };
  },

  validateAuthoring(payload): ImageChoiceDefinition {
    const record = asAuthoringRecord(payload, "image choice authoring");
    const options = parseOptions(record["options"]);
    if (options.length < 2) {
      throw new EngineError("INVALID_AUTHORING", "options must contain at least two entries.");
    }
    const correctOptionId = readString(record, "correctOptionId", "INVALID_AUTHORING");
    if (!options.some((option) => option.id === correctOptionId)) {
      throw new EngineError("INVALID_AUTHORING", "correctOptionId must match an option id.");
    }
    return { correctOptionId, options, points: readPoints(record) };
  },
};
