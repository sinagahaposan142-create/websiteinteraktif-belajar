import { QuestionDifficulty, QuestionType } from "@belajargratis/database";
import { z } from "zod";

// The per-type question `definition` (options, correct answers, scoring keys,
// tolerances, etc.) is intentionally accepted here as a permissive JSON object
// and its deep shape is validated by the engine's `validateAuthoring` in the
// service layer. This keeps a single source of truth for authoring rules (the
// engine) and avoids duplicating the 11 discriminated shapes in zod. A raw
// student answer is validated the same way via the engine's `normalizeAnswer`.
const jsonRecordSchema = z.record(z.string(), z.unknown());

const titleSchema = z
  .string()
  .trim()
  .min(2, "Title must be at least 2 characters long")
  .max(200, "Title must be at most 200 characters long");

const descriptionSchema = z
  .string()
  .trim()
  .max(10000, "Description must be at most 10000 characters long");

const promptSchema = z
  .string()
  .trim()
  .min(1, "A question prompt is required")
  .max(5000, "Prompt must be at most 5000 characters long");

const uuidSchema = (message: string) => z.string().uuid(message);

const tagSchema = z.string().trim().min(1).max(50);
const tagsSchema = z.array(tagSchema).max(50, "A question may have at most 50 tags");

const pointsSchema = z
  .number()
  .int("Points must be a whole number")
  .min(0, "Points cannot be negative")
  .max(1000, "Points must be at most 1000");

const passingScoreSchema = z
  .number()
  .int("Passing score must be a whole number")
  .min(0, "Passing score cannot be negative")
  .max(100, "Passing score is a percentage and must be at most 100");

const positiveIntSchema = (message: string) => z.number().int(message).min(1, message);

// Coerce ISO-8601 datetime strings (and Date instances) into Date objects so
// the service always deals with concrete Date values.
const dateSchema = z.coerce.date();

const quizSettingsShape = {
  availableFrom: dateSchema.nullable().optional(),
  availableUntil: dateSchema.nullable().optional(),
  classId: uuidSchema("A valid class id is required").nullable().optional(),
  description: descriptionSchema.optional(),
  maxAttempts: positiveIntSchema("maxAttempts must be a positive integer").nullable().optional(),
  passingScore: passingScoreSchema.nullable().optional(),
  questionPoolSize: positiveIntSchema("questionPoolSize must be a positive integer")
    .nullable()
    .optional(),
  randomizeAnswers: z.boolean().optional(),
  randomizeQuestions: z.boolean().optional(),
  showCorrectAnswer: z.boolean().optional(),
  showExplanation: z.boolean().optional(),
  timeLimitSeconds: positiveIntSchema("timeLimitSeconds must be a positive integer")
    .nullable()
    .optional(),
};

const availabilityWindowRefine = (value: {
  availableFrom?: Date | null;
  availableUntil?: Date | null;
}): boolean =>
  !value.availableFrom || !value.availableUntil || value.availableUntil > value.availableFrom;

export const createQuizSchema = z
  .object({
    ...quizSettingsShape,
    title: titleSchema,
  })
  .refine(availabilityWindowRefine, {
    message: "availableUntil must be after availableFrom",
    path: ["availableUntil"],
  });

// NOTE: `status` is deliberately NOT accepted here. Status transitions are
// driven by dedicated endpoints with explicit rules (publishQuiz DRAFT ->
// PUBLISHED requires >= 1 question; archiveQuiz -> ARCHIVED), so the generic
// settings update never advertises a no-op status field it would silently drop.
export const updateQuizSchema = z
  .object({
    ...quizSettingsShape,
    title: titleSchema.optional(),
  })
  .refine((value) => Object.values(value).some((field) => field !== undefined), {
    message: "At least one field must be provided",
  })
  .refine(availabilityWindowRefine, {
    message: "availableUntil must be after availableFrom",
    path: ["availableUntil"],
  });

export const createBankQuestionSchema = z.object({
  definition: jsonRecordSchema,
  difficulty: z.enum(QuestionDifficulty).optional(),
  points: pointsSchema.optional().default(1),
  prompt: promptSchema,
  subjectId: uuidSchema("A valid subject id is required").optional(),
  tags: tagsSchema.optional().default([]),
  topicId: uuidSchema("A valid topic id is required").optional(),
  type: z.enum(QuestionType),
});

export const updateBankQuestionSchema = z
  .object({
    archived: z.boolean().optional(),
    definition: jsonRecordSchema.optional(),
    difficulty: z.enum(QuestionDifficulty).nullable().optional(),
    points: pointsSchema.optional(),
    prompt: promptSchema.optional(),
    subjectId: uuidSchema("A valid subject id is required").nullable().optional(),
    tags: tagsSchema.optional(),
    topicId: uuidSchema("A valid topic id is required").nullable().optional(),
    type: z.enum(QuestionType).optional(),
  })
  .refine((value) => Object.values(value).some((field) => field !== undefined), {
    message: "At least one field must be provided",
  });

// A question is added to a quiz either inline (author it directly) or by pulling
// an existing bank question (sourceBankQuestionId). Exactly one mode is allowed.
export const addQuizQuestionSchema = z
  .object({
    definition: jsonRecordSchema.optional(),
    points: pointsSchema.optional(),
    position: z.number().int().min(0).optional(),
    prompt: promptSchema.optional(),
    sourceBankQuestionId: uuidSchema("A valid bank question id is required").optional(),
    type: z.enum(QuestionType).optional(),
  })
  .refine(
    (value) =>
      value.sourceBankQuestionId !== undefined ||
      (value.type !== undefined && value.prompt !== undefined && value.definition !== undefined),
    {
      message:
        "Provide either a sourceBankQuestionId or an inline question (type, prompt, definition)",
    },
  )
  .refine(
    (value) =>
      value.sourceBankQuestionId === undefined ||
      (value.type === undefined && value.prompt === undefined && value.definition === undefined),
    {
      message: "Provide either a sourceBankQuestionId or an inline question, not both",
      path: ["sourceBankQuestionId"],
    },
  );

export const reorderQuizQuestionsSchema = z.object({
  questionIds: z
    .array(uuidSchema("A valid question id is required"))
    .min(1, "At least one question id is required"),
});

export const listBankQuestionsQuerySchema = z.object({
  difficulty: z.enum(QuestionDifficulty).optional(),
  includeArchived: z.boolean().optional().default(false),
  search: z.string().trim().max(200).optional(),
  subjectId: uuidSchema("A valid subject id is required").optional(),
  tag: tagSchema.optional(),
  topicId: uuidSchema("A valid topic id is required").optional(),
});

export const startAttemptSchema = z.object({}).optional();

// The submitted map is quizQuestionId -> raw student answer. There is
// deliberately NO client score field: scoring is computed on the server only.
export const submitAttemptSchema = z.object({
  answers: z.record(uuidSchema("A valid question id is required"), z.unknown()),
});

export type AddQuizQuestionInput = z.infer<typeof addQuizQuestionSchema>;
export type CreateBankQuestionInput = z.infer<typeof createBankQuestionSchema>;
export type CreateQuizInput = z.infer<typeof createQuizSchema>;
export type ListBankQuestionsQuery = z.infer<typeof listBankQuestionsQuerySchema>;
export type ReorderQuizQuestionsInput = z.infer<typeof reorderQuizQuestionsSchema>;
export type StartAttemptInput = z.infer<typeof startAttemptSchema>;
export type SubmitAttemptInput = z.infer<typeof submitAttemptSchema>;
export type UpdateBankQuestionInput = z.infer<typeof updateBankQuestionSchema>;
export type UpdateQuizInput = z.infer<typeof updateQuizSchema>;
