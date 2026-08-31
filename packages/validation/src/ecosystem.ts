import { AttendanceStatus } from "@belajargratis/database";
import { z } from "zod";

const uuid = (label: string) => z.string().uuid(`A valid ${label} is required`);
const text = (min: number, max: number, label: string) =>
  z.string().trim().min(min, `${label} is required`).max(max, `${label} is too long`);

export const postAnnouncementSchema = z.object({
  body: text(1, 5000, "Body"),
  classId: uuid("class id"),
  pinned: z.boolean().optional().default(false),
  title: text(2, 200, "Title"),
});

export const startThreadSchema = z.object({
  classId: uuid("class id"),
  title: text(2, 200, "Title"),
});

export const replyThreadSchema = z.object({
  body: text(1, 5000, "Reply"),
});

export const addLibraryResourceSchema = z.object({
  classId: uuid("class id").optional(),
  description: text(1, 2000, "Description").optional(),
  subjectId: uuid("subject id").optional(),
  title: text(2, 200, "Title"),
  topicId: uuid("topic id").optional(),
  url: z.string().url("A valid URL is required").max(2000),
});

export const createFlashcardDeckSchema = z.object({
  cards: z
    .array(z.object({ back: text(1, 1000, "Back"), front: text(1, 1000, "Front") }))
    .max(500)
    .optional()
    .default([]),
  description: text(1, 2000, "Description").optional(),
  subjectId: uuid("subject id").optional(),
  title: text(2, 200, "Title"),
  topicId: uuid("topic id").optional(),
});

export const recordAttendanceSchema = z.object({
  classId: uuid("class id"),
  date: z.coerce.date(),
  entries: z
    .array(z.object({ status: z.enum(AttendanceStatus), studentId: uuid("student id") }))
    .min(1, "At least one attendance entry is required")
    .max(500),
  note: text(1, 500, "Note").optional(),
});

export const setFeatureFlagSchema = z.object({
  description: text(1, 500, "Description").optional(),
  enabled: z.boolean(),
  key: z
    .string()
    .trim()
    .regex(/^[a-z0-9][a-z0-9._-]{1,63}$/, "Key must be a slug like feature.new-thing"),
});

export type AddLibraryResourceInput = z.infer<typeof addLibraryResourceSchema>;
export type CreateFlashcardDeckInput = z.infer<typeof createFlashcardDeckSchema>;
export type PostAnnouncementInput = z.infer<typeof postAnnouncementSchema>;
export type RecordAttendanceInput = z.infer<typeof recordAttendanceSchema>;
export type ReplyThreadInput = z.infer<typeof replyThreadSchema>;
export type SetFeatureFlagInput = z.infer<typeof setFeatureFlagSchema>;
export type StartThreadInput = z.infer<typeof startThreadSchema>;
