import { getDatabase } from "@belajargratis/database";
import type {
  Lesson,
  LessonProgress,
  LessonSectionType,
  Resource,
  ResourceType,
} from "@belajargratis/database";

/**
 * Thin persistence layer for the lesson domain (lessons, sections, resources,
 * progress). All Prisma access flows through here with narrow select/include
 * so the service stays free of Prisma specifics and is unit-testable.
 */

export { recordAuditLog } from "../auth/auth.repository";
export { findMembership } from "../class/class.repository";

export interface ResourceRecord {
  readonly description: string | null;
  readonly id: string;
  readonly title: string | null;
  readonly type: ResourceType;
  readonly url: string | null;
}

export interface SectionRecord {
  readonly content: string | null;
  readonly id: string;
  readonly position: number;
  readonly resources: readonly ResourceRecord[];
  readonly title: string | null;
  readonly type: LessonSectionType;
}

export interface LessonRecord {
  readonly categoryId: string | null;
  readonly classId: string;
  readonly createdAt: Date;
  readonly description: string | null;
  readonly id: string;
  readonly resources: readonly ResourceRecord[];
  readonly sections: readonly SectionRecord[];
  readonly teacherId: string;
  readonly title: string;
  readonly updatedAt: Date;
}

export interface CreateResourceInput {
  readonly description: string | null;
  readonly title: string | null;
  readonly type: ResourceType;
  readonly url: string | null;
}

export interface CreateSectionInput {
  readonly content: string | null;
  readonly position: number;
  readonly resources: readonly CreateResourceInput[];
  readonly title: string | null;
  readonly type: LessonSectionType;
}

export interface CreateLessonInput {
  readonly categoryId: string | null;
  readonly classId: string;
  readonly description: string | null;
  readonly sections: readonly CreateSectionInput[];
  readonly teacherId: string;
  readonly title: string;
}

const resourceSelect = {
  description: true,
  id: true,
  title: true,
  type: true,
  url: true,
} as const;

const lessonInclude = {
  resources: { orderBy: { createdAt: "asc" }, select: resourceSelect },
  sections: {
    orderBy: { position: "asc" },
    select: {
      content: true,
      id: true,
      position: true,
      resources: { orderBy: { createdAt: "asc" }, select: resourceSelect },
      title: true,
      type: true,
    },
  },
} as const;

export async function createLesson(input: CreateLessonInput): Promise<LessonRecord> {
  return getDatabase().lesson.create({
    data: {
      categoryId: input.categoryId,
      classId: input.classId,
      description: input.description,
      sections: {
        create: input.sections.map((section) => ({
          content: section.content,
          position: section.position,
          resources: {
            create: section.resources.map((resource) => ({
              description: resource.description,
              title: resource.title,
              type: resource.type,
              url: resource.url,
            })),
          },
          title: section.title,
          type: section.type,
        })),
      },
      teacherId: input.teacherId,
      title: input.title,
    },
    select: {
      categoryId: true,
      classId: true,
      createdAt: true,
      description: true,
      id: true,
      teacherId: true,
      title: true,
      updatedAt: true,
      ...lessonInclude,
    },
  });
}

export async function findLessonById(id: string): Promise<LessonRecord | null> {
  return getDatabase().lesson.findUnique({
    select: {
      categoryId: true,
      classId: true,
      createdAt: true,
      description: true,
      id: true,
      teacherId: true,
      title: true,
      updatedAt: true,
      ...lessonInclude,
    },
    where: { id },
  });
}

export async function findLessonSummary(id: string): Promise<Lesson | null> {
  return getDatabase().lesson.findUnique({ where: { id } });
}

export async function listLessonsForClass(classId: string): Promise<LessonRecord[]> {
  return getDatabase().lesson.findMany({
    orderBy: { createdAt: "desc" },
    select: {
      categoryId: true,
      classId: true,
      createdAt: true,
      description: true,
      id: true,
      teacherId: true,
      title: true,
      updatedAt: true,
      ...lessonInclude,
    },
    where: { classId },
  });
}

export async function addSection(
  lessonId: string,
  input: CreateSectionInput,
): Promise<SectionRecord> {
  return getDatabase().lessonSection.create({
    data: {
      content: input.content,
      lessonId,
      position: input.position,
      resources: {
        create: input.resources.map((resource) => ({
          description: resource.description,
          title: resource.title,
          type: resource.type,
          url: resource.url,
        })),
      },
      title: input.title,
      type: input.type,
    },
    select: {
      content: true,
      id: true,
      position: true,
      resources: { orderBy: { createdAt: "asc" }, select: resourceSelect },
      title: true,
      type: true,
    },
  });
}

export async function addResource(lessonId: string, input: CreateResourceInput): Promise<Resource> {
  return getDatabase().resource.create({
    data: {
      description: input.description,
      lessonId,
      title: input.title,
      type: input.type,
      url: input.url,
    },
  });
}

export async function findProgress(
  lessonId: string,
  studentId: string,
): Promise<LessonProgress | null> {
  return getDatabase().lessonProgress.findUnique({
    where: { lessonId_studentId: { lessonId, studentId } },
  });
}

export async function upsertProgress(
  lessonId: string,
  studentId: string,
  completed: boolean,
  completedAt: Date | null,
): Promise<LessonProgress> {
  const now = new Date();
  // completedAt is resolved by the service so completion is sticky: the caller
  // preserves the original completion timestamp when a lesson is toggled back
  // to incomplete rather than discarding it here.
  return getDatabase().lessonProgress.upsert({
    create: { completed, completedAt, lastViewedAt: now, lessonId, studentId },
    update: { completed, completedAt, lastViewedAt: now },
    where: { lessonId_studentId: { lessonId, studentId } },
  });
}

export async function touchLastViewed(
  lessonId: string,
  studentId: string,
): Promise<LessonProgress> {
  const now = new Date();
  return getDatabase().lessonProgress.upsert({
    create: { lastViewedAt: now, lessonId, studentId },
    update: { lastViewedAt: now },
    where: { lessonId_studentId: { lessonId, studentId } },
  });
}
