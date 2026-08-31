import { AssignmentStatus } from "@belajargratis/database";
import { z } from "zod";

const assignmentTitleSchema = z
  .string()
  .trim()
  .min(2, "Assignment title must be at least 2 characters long")
  .max(200, "Assignment title must be at most 200 characters long");

const assignmentDescriptionSchema = z
  .string()
  .trim()
  .max(10000, "Description must be at most 10000 characters long");

const classIdSchema = z.string().uuid("A valid class id is required");

// Coerce ISO-8601 datetime strings (and Date instances) into Date objects so
// the service always deals with concrete Date values.
const dateSchema = z.coerce.date();

const submissionContentSchema = z
  .string()
  .trim()
  .min(1, "Submission content is required")
  .max(50000, "Submission content must be at most 50000 characters long");

export const createAssignmentSchema = z
  .object({
    classId: classIdSchema,
    description: assignmentDescriptionSchema.optional(),
    dueAt: dateSchema.optional(),
    scheduledAt: dateSchema.optional(),
    status: z.enum(AssignmentStatus).optional().default(AssignmentStatus.DRAFT),
    title: assignmentTitleSchema,
  })
  .refine(
    (value) =>
      value.dueAt === undefined ||
      value.scheduledAt === undefined ||
      value.dueAt > value.scheduledAt,
    { message: "The deadline must be after the scheduled time", path: ["dueAt"] },
  );

export const publishAssignmentSchema = z.object({}).optional();

export const scheduleAssignmentSchema = z.object({
  scheduledAt: dateSchema,
});

export const submitAssignmentSchema = z.object({
  content: submissionContentSchema,
});

export const updateAssignmentSchema = z
  .object({
    description: assignmentDescriptionSchema.optional(),
    dueAt: dateSchema.nullable().optional(),
    scheduledAt: dateSchema.nullable().optional(),
    title: assignmentTitleSchema.optional(),
  })
  .refine(
    (value) =>
      value.description !== undefined ||
      value.dueAt !== undefined ||
      value.scheduledAt !== undefined ||
      value.title !== undefined,
    "At least one field must be provided",
  )
  .refine((value) => !value.dueAt || !value.scheduledAt || value.dueAt > value.scheduledAt, {
    message: "The deadline must be after the scheduled time",
    path: ["dueAt"],
  });

export type CreateAssignmentInput = z.infer<typeof createAssignmentSchema>;
export type PublishAssignmentInput = z.infer<typeof publishAssignmentSchema>;
export type ScheduleAssignmentInput = z.infer<typeof scheduleAssignmentSchema>;
export type SubmitAssignmentInput = z.infer<typeof submitAssignmentSchema>;
export type UpdateAssignmentInput = z.infer<typeof updateAssignmentSchema>;
