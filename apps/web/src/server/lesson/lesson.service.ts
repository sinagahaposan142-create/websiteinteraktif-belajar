import type { AuthenticatedUser } from "@belajargratis/shared-types";
import { AppError } from "@belajargratis/utils";
import type {
  AddResourceInput,
  AddSectionInput,
  CreateLessonInput,
  MarkProgressInput,
} from "@belajargratis/validation";

import type { RequestContext } from "../auth/request-context";
import * as classRepository from "../class/class.repository";
import * as subjectRepository from "../subject/subject.repository";
import * as repository from "./lesson.repository";

export interface ResourceDto {
  readonly description: string | null;
  readonly id: string;
  readonly title: string | null;
  readonly type: string;
  readonly url: string | null;
}

export interface SectionDto {
  readonly content: string | null;
  readonly id: string;
  readonly position: number;
  readonly resources: readonly ResourceDto[];
  readonly title: string | null;
  readonly type: string;
}

export interface LessonProgressDto {
  readonly completed: boolean;
  readonly completedAt: string | null;
  readonly lastViewedAt: string;
}

export interface LessonDto {
  readonly categoryId: string | null;
  readonly classId: string;
  readonly createdAt: string;
  readonly description: string | null;
  readonly id: string;
  readonly resources: readonly ResourceDto[];
  readonly sections: readonly SectionDto[];
  readonly teacherId: string;
  readonly title: string;
  readonly updatedAt: string;
  readonly viewerProgress: LessonProgressDto | null;
}

function badRequest(message: string): AppError {
  return new AppError(message, { code: "BAD_REQUEST", expose: true, statusCode: 400 });
}

function forbidden(message: string): AppError {
  return new AppError(message, { code: "FORBIDDEN", expose: true, statusCode: 403 });
}

function notFound(message: string): AppError {
  return new AppError(message, { code: "NOT_FOUND", expose: true, statusCode: 404 });
}

function toResourceDto(record: repository.ResourceRecord): ResourceDto {
  return {
    description: record.description,
    id: record.id,
    title: record.title,
    type: record.type,
    url: record.url,
  };
}

function toSectionDto(record: repository.SectionRecord): SectionDto {
  // NOTE: QUIZ sections/resources are stored as inert placeholders only. The
  // quiz-taking / grading engine is intentionally deferred (Phase 6+); this
  // service never executes or scores a quiz, it just persists and returns it.
  return {
    content: record.content,
    id: record.id,
    position: record.position,
    resources: record.resources.map(toResourceDto),
    title: record.title,
    type: record.type,
  };
}

function toLessonDto(
  record: repository.LessonRecord,
  viewerProgress: LessonProgressDto | null,
): LessonDto {
  return {
    categoryId: record.categoryId,
    classId: record.classId,
    createdAt: record.createdAt.toISOString(),
    description: record.description,
    id: record.id,
    resources: record.resources.map(toResourceDto),
    sections: record.sections.map(toSectionDto),
    teacherId: record.teacherId,
    title: record.title,
    updatedAt: record.updatedAt.toISOString(),
    viewerProgress,
  };
}

async function assertOwnsClass(classId: string, actor: AuthenticatedUser): Promise<void> {
  const record = await classRepository.findClassById(classId);
  if (!record) {
    throw notFound("Class not found.");
  }
  if (record.teacherId !== actor.id) {
    throw forbidden("You do not manage this class.");
  }
}

async function assertOwnsLesson(
  lesson: repository.LessonRecord,
  actor: AuthenticatedUser,
): Promise<void> {
  if (lesson.teacherId === actor.id) {
    return;
  }
  const record = await classRepository.findClassById(lesson.classId);
  if (!record || record.teacherId !== actor.id) {
    throw forbidden("You do not manage this lesson.");
  }
}

/**
 * Authorizes read access to a lesson's class: the owning teacher, or a student
 * with an ACTIVE membership. Anyone else is FORBIDDEN.
 */
async function assertCanRead(
  lesson: Pick<repository.LessonRecord, "classId" | "teacherId">,
  actor: AuthenticatedUser,
): Promise<void> {
  if (lesson.teacherId === actor.id) {
    return;
  }
  const classRecord = await classRepository.findClassById(lesson.classId);
  if (classRecord && classRecord.teacherId === actor.id) {
    return;
  }
  const membership = await classRepository.findMembership(lesson.classId, actor.id);
  if (!membership || membership.status !== "ACTIVE") {
    throw forbidden("You are not a member of this class.");
  }
}

async function assertActiveMember(classId: string, actor: AuthenticatedUser): Promise<void> {
  const membership = await classRepository.findMembership(classId, actor.id);
  if (!membership || membership.status !== "ACTIVE") {
    throw forbidden("You are not a member of this class.");
  }
}

export async function createLesson(
  input: CreateLessonInput,
  actor: AuthenticatedUser,
  context: RequestContext,
): Promise<LessonDto> {
  await assertOwnsClass(input.classId, actor);

  // Validate the optional parent category up front (mirroring the taxonomy
  // services) so an unknown id yields a clean BAD_REQUEST instead of an opaque
  // Prisma foreign-key error at insert time.
  if (input.categoryId) {
    const category = await subjectRepository.findCategoryById(input.categoryId);
    if (!category) {
      throw badRequest("The referenced category does not exist.");
    }
  }

  const record = await repository.createLesson({
    categoryId: input.categoryId ?? null,
    classId: input.classId,
    description: input.description ?? null,
    sections: (input.sections ?? []).map((section, index) => ({
      content: section.content ?? null,
      position: section.position ?? index,
      resources: (section.resources ?? []).map((resource) => ({
        description: resource.description ?? null,
        title: resource.title ?? null,
        type: resource.type,
        url: resource.url ?? null,
      })),
      title: section.title ?? null,
      type: section.type,
    })),
    teacherId: actor.id,
    title: input.title,
  });

  await repository.recordAuditLog({
    action: "lesson.create",
    actorId: actor.id,
    ipAddress: context.ipAddress,
    targetId: record.id,
    targetType: "lesson",
    userAgent: context.userAgent,
  });

  return toLessonDto(record, null);
}

export async function addSection(
  lessonId: string,
  input: AddSectionInput,
  actor: AuthenticatedUser,
  context: RequestContext,
): Promise<SectionDto> {
  const lesson = await repository.findLessonById(lessonId);
  if (!lesson) {
    throw notFound("Lesson not found.");
  }
  await assertOwnsLesson(lesson, actor);

  const record = await repository.addSection(lessonId, {
    content: input.content ?? null,
    position: input.position ?? lesson.sections.length,
    resources: (input.resources ?? []).map((resource) => ({
      description: resource.description ?? null,
      title: resource.title ?? null,
      type: resource.type,
      url: resource.url ?? null,
    })),
    title: input.title ?? null,
    type: input.type,
  });

  await repository.recordAuditLog({
    action: "lesson.section.add",
    actorId: actor.id,
    ipAddress: context.ipAddress,
    targetId: lessonId,
    targetType: "lesson",
    userAgent: context.userAgent,
  });

  return toSectionDto(record);
}

export async function addResource(
  lessonId: string,
  input: AddResourceInput,
  actor: AuthenticatedUser,
  context: RequestContext,
): Promise<ResourceDto> {
  const lesson = await repository.findLessonById(lessonId);
  if (!lesson) {
    throw notFound("Lesson not found.");
  }
  await assertOwnsLesson(lesson, actor);

  const record = await repository.addResource(lessonId, {
    description: input.description ?? null,
    title: input.title ?? null,
    type: input.type,
    url: input.url ?? null,
  });

  await repository.recordAuditLog({
    action: "lesson.resource.add",
    actorId: actor.id,
    ipAddress: context.ipAddress,
    targetId: lessonId,
    targetType: "lesson",
    userAgent: context.userAgent,
  });

  return {
    description: record.description,
    id: record.id,
    title: record.title,
    type: record.type,
    url: record.url,
  };
}

export async function getLesson(lessonId: string, actor: AuthenticatedUser): Promise<LessonDto> {
  const lesson = await repository.findLessonById(lessonId);
  if (!lesson) {
    throw notFound("Lesson not found.");
  }
  await assertCanRead(lesson, actor);

  // For a student viewer, touch lastViewedAt and surface their progress.
  let viewerProgress: LessonProgressDto | null = null;
  if (actor.role === "STUDENT") {
    const progress = await repository.touchLastViewed(lessonId, actor.id);
    viewerProgress = {
      completed: progress.completed,
      completedAt: progress.completedAt ? progress.completedAt.toISOString() : null,
      lastViewedAt: progress.lastViewedAt.toISOString(),
    };
  }

  return toLessonDto(lesson, viewerProgress);
}

export async function listClassLessons(
  classId: string,
  actor: AuthenticatedUser,
): Promise<LessonDto[]> {
  const classRecord = await classRepository.findClassById(classId);
  if (!classRecord) {
    throw notFound("Class not found.");
  }
  if (classRecord.teacherId !== actor.id) {
    await assertActiveMember(classId, actor);
  }

  const records = await repository.listLessonsForClass(classId);
  return records.map((record) => toLessonDto(record, null));
}

export async function recordProgress(
  lessonId: string,
  input: MarkProgressInput,
  actor: AuthenticatedUser,
  context: RequestContext,
): Promise<LessonProgressDto> {
  const lesson = await repository.findLessonSummary(lessonId);
  if (!lesson) {
    throw notFound("Lesson not found.");
  }
  await assertActiveMember(lesson.classId, actor);

  // Writing progress is a mutation, so an archived class freezes it: students
  // may keep reading an archived class's material (see getLesson), but they
  // cannot record new progress against it.
  const classRecord = await classRepository.findClassById(lesson.classId);
  if (classRecord && classRecord.status === "ARCHIVED") {
    throw forbidden("This class is archived and no longer accepts progress updates.");
  }

  // Completion is sticky: once a lesson has a completedAt, re-marking it
  // incomplete preserves the original timestamp instead of discarding it.
  const existing = await repository.findProgress(lessonId, actor.id);
  const completedAt = input.completed
    ? (existing?.completedAt ?? new Date())
    : (existing?.completedAt ?? null);

  const progress = await repository.upsertProgress(
    lessonId,
    actor.id,
    input.completed,
    completedAt,
  );

  await repository.recordAuditLog({
    action: "lesson.progress",
    actorId: actor.id,
    ipAddress: context.ipAddress,
    targetId: lessonId,
    targetType: "lesson_progress",
    userAgent: context.userAgent,
  });

  return {
    completed: progress.completed,
    completedAt: progress.completedAt ? progress.completedAt.toISOString() : null,
    lastViewedAt: progress.lastViewedAt.toISOString(),
  };
}
