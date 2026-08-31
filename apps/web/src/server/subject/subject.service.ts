import type { AuthenticatedUser } from "@belajargratis/shared-types";
import type { Category, Subject, Topic } from "@belajargratis/database";
import { AppError } from "@belajargratis/utils";
import type {
  CreateCategoryInput,
  CreateSubjectInput,
  CreateTopicInput,
} from "@belajargratis/validation";

import type { RequestContext } from "../auth/request-context";
import * as repository from "./subject.repository";

export interface SubjectDto {
  readonly createdAt: string;
  readonly description: string | null;
  readonly id: string;
  readonly name: string;
  readonly updatedAt: string;
}

export interface TopicDto {
  readonly createdAt: string;
  readonly description: string | null;
  readonly id: string;
  readonly name: string;
  readonly subjectId: string;
  readonly updatedAt: string;
}

export interface CategoryDto {
  readonly createdAt: string;
  readonly description: string | null;
  readonly id: string;
  readonly name: string;
  readonly topicId: string;
  readonly updatedAt: string;
}

function conflict(message: string): AppError {
  return new AppError(message, { code: "CONFLICT", expose: true, statusCode: 409 });
}

function notFound(message: string): AppError {
  return new AppError(message, { code: "NOT_FOUND", expose: true, statusCode: 404 });
}

function toSubjectDto(record: Subject): SubjectDto {
  return {
    createdAt: record.createdAt.toISOString(),
    description: record.description,
    id: record.id,
    name: record.name,
    updatedAt: record.updatedAt.toISOString(),
  };
}

function toTopicDto(record: Topic): TopicDto {
  return {
    createdAt: record.createdAt.toISOString(),
    description: record.description,
    id: record.id,
    name: record.name,
    subjectId: record.subjectId,
    updatedAt: record.updatedAt.toISOString(),
  };
}

function toCategoryDto(record: Category): CategoryDto {
  return {
    createdAt: record.createdAt.toISOString(),
    description: record.description,
    id: record.id,
    name: record.name,
    topicId: record.topicId,
    updatedAt: record.updatedAt.toISOString(),
  };
}

export async function createSubject(
  input: CreateSubjectInput,
  actor: AuthenticatedUser,
  context: RequestContext,
): Promise<SubjectDto> {
  const existing = await repository.findSubjectByName(input.name);
  if (existing) {
    throw conflict("A subject with that name already exists.");
  }

  const record = await repository.createSubject({
    description: input.description ?? null,
    name: input.name,
  });

  await repository.recordAuditLog({
    action: "subject.create",
    actorId: actor.id,
    ipAddress: context.ipAddress,
    targetId: record.id,
    targetType: "subject",
    userAgent: context.userAgent,
  });

  return toSubjectDto(record);
}

export async function listSubjects(): Promise<SubjectDto[]> {
  const records = await repository.listSubjects();
  return records.map(toSubjectDto);
}

export async function createTopic(
  input: CreateTopicInput,
  actor: AuthenticatedUser,
  context: RequestContext,
): Promise<TopicDto> {
  const subject = await repository.findSubjectById(input.subjectId);
  if (!subject) {
    throw notFound("Subject not found.");
  }

  const existing = await repository.findTopicByName(input.subjectId, input.name);
  if (existing) {
    throw conflict("A topic with that name already exists in this subject.");
  }

  const record = await repository.createTopic({
    description: input.description ?? null,
    name: input.name,
    subjectId: input.subjectId,
  });

  await repository.recordAuditLog({
    action: "topic.create",
    actorId: actor.id,
    ipAddress: context.ipAddress,
    targetId: record.id,
    targetType: "topic",
    userAgent: context.userAgent,
  });

  return toTopicDto(record);
}

export async function listTopics(subjectId: string): Promise<TopicDto[]> {
  const subject = await repository.findSubjectById(subjectId);
  if (!subject) {
    throw notFound("Subject not found.");
  }
  const records = await repository.listTopicsForSubject(subjectId);
  return records.map(toTopicDto);
}

export async function createCategory(
  input: CreateCategoryInput,
  actor: AuthenticatedUser,
  context: RequestContext,
): Promise<CategoryDto> {
  const topic = await repository.findTopicById(input.topicId);
  if (!topic) {
    throw notFound("Topic not found.");
  }

  const existing = await repository.findCategoryByName(input.topicId, input.name);
  if (existing) {
    throw conflict("A category with that name already exists in this topic.");
  }

  const record = await repository.createCategory({
    description: input.description ?? null,
    name: input.name,
    topicId: input.topicId,
  });

  await repository.recordAuditLog({
    action: "category.create",
    actorId: actor.id,
    ipAddress: context.ipAddress,
    targetId: record.id,
    targetType: "category",
    userAgent: context.userAgent,
  });

  return toCategoryDto(record);
}

export async function listCategories(topicId: string): Promise<CategoryDto[]> {
  const topic = await repository.findTopicById(topicId);
  if (!topic) {
    throw notFound("Topic not found.");
  }
  const records = await repository.listCategoriesForTopic(topicId);
  return records.map(toCategoryDto);
}
