import { z } from "zod";

const classNameSchema = z
  .string()
  .trim()
  .min(2, "Class name must be at least 2 characters long")
  .max(120, "Class name must be at most 120 characters long");

const classDescriptionSchema = z
  .string()
  .trim()
  .max(2000, "Description must be at most 2000 characters long");

const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(3, "A valid email address is required")
  .max(254, "Email address is too long")
  .refine((value) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value), "A valid email address is required");

const joinCodeSchema = z
  .string()
  .trim()
  .toUpperCase()
  .min(6, "A join code must be at least 6 characters long")
  .max(12, "A join code must be at most 12 characters long");

const studentIdSchema = z.string().uuid("A valid student id is required");

export const createClassSchema = z.object({
  allowSelfLeave: z.boolean().optional(),
  description: classDescriptionSchema.optional(),
  name: classNameSchema,
});

export const updateClassSchema = z
  .object({
    allowSelfLeave: z.boolean().optional(),
    description: classDescriptionSchema.optional(),
    name: classNameSchema.optional(),
  })
  .refine(
    (value) =>
      value.allowSelfLeave !== undefined ||
      value.description !== undefined ||
      value.name !== undefined,
    "At least one field must be provided",
  );

export const joinClassSchema = z.object({
  joinCode: joinCodeSchema,
});

export const addStudentSchema = z.object({
  email: emailSchema,
});

export const removeStudentSchema = z.object({
  studentId: studentIdSchema,
});

export type AddStudentInput = z.infer<typeof addStudentSchema>;
export type CreateClassInput = z.infer<typeof createClassSchema>;
export type JoinClassInput = z.infer<typeof joinClassSchema>;
export type RemoveStudentInput = z.infer<typeof removeStudentSchema>;
export type UpdateClassInput = z.infer<typeof updateClassSchema>;
