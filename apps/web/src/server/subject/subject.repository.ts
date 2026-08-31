import { getDatabase } from "@belajargratis/database";
import type { Category, Subject, Topic } from "@belajargratis/database";

/**
 * Thin persistence layer for the subject taxonomy (subject/topic/category).
 * All Prisma access flows through here so the service stays free of Prisma
 * specifics and can be unit-tested against a small interface.
 */

export { recordAuditLog } from "../auth/auth.repository";

export interface CreateSubjectInput {
  readonly description: string | null;
  readonly name: string;
}

export interface CreateTopicInput {
  readonly description: string | null;
  readonly name: string;
  readonly subjectId: string;
}

export interface CreateCategoryInput {
  readonly description: string | null;
  readonly name: string;
  readonly topicId: string;
}

export async function createSubject(input: CreateSubjectInput): Promise<Subject> {
  return getDatabase().subject.create({
    data: { description: input.description, name: input.name },
  });
}

export async function findSubjectById(id: string): Promise<Subject | null> {
  return getDatabase().subject.findUnique({ where: { id } });
}

export async function findSubjectByName(name: string): Promise<Subject | null> {
  return getDatabase().subject.findUnique({ where: { name } });
}

export async function listSubjects(): Promise<Subject[]> {
  return getDatabase().subject.findMany({ orderBy: { name: "asc" } });
}

export async function createTopic(input: CreateTopicInput): Promise<Topic> {
  return getDatabase().topic.create({
    data: { description: input.description, name: input.name, subjectId: input.subjectId },
  });
}

export async function findTopicById(id: string): Promise<Topic | null> {
  return getDatabase().topic.findUnique({ where: { id } });
}

export async function findTopicByName(subjectId: string, name: string): Promise<Topic | null> {
  return getDatabase().topic.findUnique({ where: { subjectId_name: { name, subjectId } } });
}

export async function listTopicsForSubject(subjectId: string): Promise<Topic[]> {
  return getDatabase().topic.findMany({ orderBy: { name: "asc" }, where: { subjectId } });
}

export async function createCategory(input: CreateCategoryInput): Promise<Category> {
  return getDatabase().category.create({
    data: { description: input.description, name: input.name, topicId: input.topicId },
  });
}

export async function findCategoryById(id: string): Promise<Category | null> {
  return getDatabase().category.findUnique({ where: { id } });
}

export async function findCategoryByName(topicId: string, name: string): Promise<Category | null> {
  return getDatabase().category.findUnique({ where: { topicId_name: { name, topicId } } });
}

export async function listCategoriesForTopic(topicId: string): Promise<Category[]> {
  return getDatabase().category.findMany({ orderBy: { name: "asc" }, where: { topicId } });
}
