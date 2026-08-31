import { LessonSectionType, ResourceType } from "@belajargratis/database";
import { z } from "zod";

const taxonomyNameSchema = z
  .string()
  .trim()
  .min(2, "Name must be at least 2 characters long")
  .max(120, "Name must be at most 120 characters long");

const taxonomyDescriptionSchema = z
  .string()
  .trim()
  .max(2000, "Description must be at most 2000 characters long");

const lessonTitleSchema = z
  .string()
  .trim()
  .min(2, "Lesson title must be at least 2 characters long")
  .max(200, "Lesson title must be at most 200 characters long");

const lessonDescriptionSchema = z
  .string()
  .trim()
  .max(5000, "Description must be at most 5000 characters long");

const sectionTitleSchema = z
  .string()
  .trim()
  .max(200, "Section title must be at most 200 characters long");

const sectionContentSchema = z
  .string()
  .trim()
  .max(20000, "Section content must be at most 20000 characters long");

const resourceTitleSchema = z
  .string()
  .trim()
  .max(200, "Resource title must be at most 200 characters long");

const resourceUrlSchema = z.string().trim().url("A valid URL is required").max(2048);

const resourceDescriptionSchema = z
  .string()
  .trim()
  .max(2000, "Resource description must be at most 2000 characters long");

const subjectIdSchema = z.string().uuid("A valid subject id is required");
const topicIdSchema = z.string().uuid("A valid topic id is required");
const categoryIdSchema = z.string().uuid("A valid category id is required");

const resourceInputSchema = z.object({
  description: resourceDescriptionSchema.optional(),
  title: resourceTitleSchema.optional(),
  type: z.enum(ResourceType),
  url: resourceUrlSchema.optional(),
});

const sectionInputSchema = z.object({
  content: sectionContentSchema.optional(),
  position: z.number().int().min(0).max(10000).optional(),
  resources: z.array(resourceInputSchema).max(50).optional(),
  title: sectionTitleSchema.optional(),
  type: z.enum(LessonSectionType),
});

export const createCategorySchema = z.object({
  description: taxonomyDescriptionSchema.optional(),
  name: taxonomyNameSchema,
  topicId: topicIdSchema,
});

export const createLessonSchema = z.object({
  categoryId: categoryIdSchema.optional(),
  classId: z.string().uuid("A valid class id is required"),
  description: lessonDescriptionSchema.optional(),
  sections: z.array(sectionInputSchema).max(100).optional(),
  title: lessonTitleSchema,
});

export const createSubjectSchema = z.object({
  description: taxonomyDescriptionSchema.optional(),
  name: taxonomyNameSchema,
});

export const createTopicSchema = z.object({
  description: taxonomyDescriptionSchema.optional(),
  name: taxonomyNameSchema,
  subjectId: subjectIdSchema,
});

export const addResourceSchema = resourceInputSchema;

export const addSectionSchema = sectionInputSchema;

export const markProgressSchema = z.object({
  completed: z.boolean(),
});

export type AddResourceInput = z.infer<typeof addResourceSchema>;
export type AddSectionInput = z.infer<typeof addSectionSchema>;
export type CreateCategoryInput = z.infer<typeof createCategorySchema>;
export type CreateLessonInput = z.infer<typeof createLessonSchema>;
export type CreateSubjectInput = z.infer<typeof createSubjectSchema>;
export type CreateTopicInput = z.infer<typeof createTopicSchema>;
export type LessonResourceInput = z.infer<typeof resourceInputSchema>;
export type LessonSectionInput = z.infer<typeof sectionInputSchema>;
export type MarkProgressInput = z.infer<typeof markProgressSchema>;
