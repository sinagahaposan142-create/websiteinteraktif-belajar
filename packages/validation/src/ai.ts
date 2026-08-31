import { z } from "zod";

/** Question types the AI generator supports (subset of the engine's 11). */
export const AI_GENERATABLE_QUESTION_TYPES = [
  "MULTIPLE_CHOICE",
  "MULTIPLE_SELECT",
  "TRUE_FALSE",
  "SHORT_ANSWER",
  "NUMERIC",
] as const;

const trimmed = (min: number, max: number, label: string) =>
  z.string().trim().min(min, `${label} is required`).max(max, `${label} is too long`);

export const generateQuestionsSchema = z.object({
  difficulty: z.enum(["EASY", "MEDIUM", "HARD"]),
  grade: trimmed(1, 40, "Grade"),
  learningObjective: trimmed(3, 500, "Learning objective"),
  numberOfQuestions: z.coerce.number().int().min(1).max(20),
  questionTypes: z.array(z.enum(AI_GENERATABLE_QUESTION_TYPES)).min(1).max(5),
  subject: trimmed(1, 120, "Subject"),
  topic: trimmed(1, 120, "Topic"),
});

/** A teacher accepting a previewed/edited generated question into the bank. */
export const acceptGeneratedQuestionSchema = z.object({
  difficulty: z.enum(["EASY", "MEDIUM", "HARD"]).optional(),
  explanation: trimmed(1, 2000, "Explanation"),
  prompt: trimmed(3, 1000, "Prompt"),
  subjectId: z.string().uuid("A valid subject id is required").optional(),
  tags: z.array(z.string().trim().min(1).max(40)).max(20).optional().default([]),
  topicId: z.string().uuid("A valid topic id is required").optional(),
  // The engine-shaped authoring definition (re-validated server-side on accept).
  type: z.enum(AI_GENERATABLE_QUESTION_TYPES),
  definition: z.unknown(),
});

export type AcceptGeneratedQuestionInput = z.infer<typeof acceptGeneratedQuestionSchema>;
export type GenerateQuestionsInput = z.infer<typeof generateQuestionsSchema>;
