import type { AuthenticatedUser } from "@belajargratis/shared-types";
import { beforeEach, describe, expect, it, vi } from "vitest";

import * as classRepository from "../class/class.repository";
import * as subjectRepository from "../subject/subject.repository";
import * as repository from "./lesson.repository";
import {
  addSection,
  createLesson,
  getLesson,
  listClassLessons,
  recordProgress,
} from "./lesson.service";

vi.mock("./lesson.repository", () => ({
  addResource: vi.fn(),
  addSection: vi.fn(),
  createLesson: vi.fn(),
  findLessonById: vi.fn(),
  findLessonSummary: vi.fn(),
  findMembership: vi.fn(),
  findProgress: vi.fn(),
  listLessonsForClass: vi.fn(),
  recordAuditLog: vi.fn(),
  touchLastViewed: vi.fn(),
  upsertProgress: vi.fn(),
}));

vi.mock("../class/class.repository", () => ({
  findClassById: vi.fn(),
  findMembership: vi.fn(),
}));

vi.mock("../subject/subject.repository", () => ({
  findCategoryById: vi.fn(),
}));

const mocked = vi.mocked(repository);
const mockedClass = vi.mocked(classRepository);
const mockedSubject = vi.mocked(subjectRepository);
const context = { ipAddress: "127.0.0.1", userAgent: "vitest" };

const teacher: AuthenticatedUser = {
  displayName: "Guru Budi",
  email: "guru@sekolah.id",
  id: "teacher-1",
  role: "TEACHER",
  status: "ACTIVE",
};

const otherTeacher: AuthenticatedUser = {
  displayName: "Guru Lain",
  email: "lain@sekolah.id",
  id: "teacher-2",
  role: "TEACHER",
  status: "ACTIVE",
};

const student: AuthenticatedUser = {
  displayName: "Siswa Ani",
  email: "ani@sekolah.id",
  id: "student-1",
  role: "STUDENT",
  status: "ACTIVE",
};

const now = new Date("2026-01-01T00:00:00.000Z");

function buildClass(
  overrides: Partial<Awaited<ReturnType<typeof classRepository.findClassById>>> = {},
) {
  return {
    allowSelfLeave: true,
    createdAt: now,
    description: null,
    id: "class-1",
    joinCode: "ABCDEFGH",
    name: "Kelas Matematika",
    status: "ACTIVE",
    teacherId: "teacher-1",
    updatedAt: now,
    ...overrides,
  } as NonNullable<Awaited<ReturnType<typeof classRepository.findClassById>>>;
}

function buildMembership(
  overrides: Partial<Awaited<ReturnType<typeof classRepository.findMembership>>> = {},
) {
  return {
    classId: "class-1",
    createdAt: now,
    id: "membership-1",
    joinedAt: now,
    status: "ACTIVE",
    studentId: "student-1",
    updatedAt: now,
    ...overrides,
  } as NonNullable<Awaited<ReturnType<typeof classRepository.findMembership>>>;
}

function buildLessonRecord(
  overrides: Partial<Awaited<ReturnType<typeof repository.findLessonById>>> = {},
) {
  return {
    categoryId: null,
    classId: "class-1",
    createdAt: now,
    description: null,
    id: "lesson-1",
    resources: [],
    sections: [],
    teacherId: "teacher-1",
    title: "Pengenalan Aljabar",
    updatedAt: now,
    ...overrides,
  } as NonNullable<Awaited<ReturnType<typeof repository.findLessonById>>>;
}

beforeEach(() => {
  // resetAllMocks (not just clearAllMocks) so mockResolvedValue implementations
  // set by one test never leak into the next; each test declares the exact
  // repository responses it needs.
  vi.resetAllMocks();
});

describe("createLesson", () => {
  it("rejects a teacher who does not own the target class with FORBIDDEN", async () => {
    mockedClass.findClassById.mockResolvedValue(buildClass({ teacherId: "teacher-1" }));

    await expect(
      createLesson({ classId: "class-1", title: "Materi" }, otherTeacher, context),
    ).rejects.toMatchObject({ code: "FORBIDDEN", statusCode: 403 });
    expect(mocked.createLesson).not.toHaveBeenCalled();
  });

  it("creates a lesson with nested sections and resources (QUIZ stored, not executed)", async () => {
    mockedClass.findClassById.mockResolvedValue(buildClass());
    mocked.createLesson.mockImplementation(async (input) =>
      buildLessonRecord({
        sections: input.sections.map((section, index) => ({
          content: section.content,
          id: `section-${index}`,
          position: section.position,
          resources: section.resources.map((resource, resourceIndex) => ({
            description: resource.description,
            id: `resource-${index}-${resourceIndex}`,
            title: resource.title,
            type: resource.type,
            url: resource.url,
          })),
          title: section.title,
          type: section.type,
        })),
        title: input.title,
      }),
    );

    const result = await createLesson(
      {
        classId: "class-1",
        sections: [
          { content: "Selamat datang", title: "Intro", type: "TEXT" },
          {
            resources: [{ type: "PDF", url: "https://example.test/materi.pdf" }],
            title: "Kuis pemanasan",
            type: "QUIZ",
          },
        ],
        title: "Pengenalan Aljabar",
      },
      teacher,
      context,
    );

    const created = mocked.createLesson.mock.calls[0]?.[0];
    expect(created?.teacherId).toBe("teacher-1");
    expect(created?.sections).toHaveLength(2);
    // Positions default to array index when omitted.
    expect(created?.sections[0]?.position).toBe(0);
    expect(created?.sections[1]?.position).toBe(1);
    // QUIZ section is stored verbatim; no execution/grading occurs.
    expect(created?.sections[1]?.type).toBe("QUIZ");
    expect(result.sections[1]?.type).toBe("QUIZ");
    expect(result.sections[1]?.resources[0]?.type).toBe("PDF");
    expect(mocked.recordAuditLog).toHaveBeenCalledWith(
      expect.objectContaining({ action: "lesson.create" }),
    );
  });

  it("rejects a lesson referencing a non-existent category with BAD_REQUEST", async () => {
    mockedClass.findClassById.mockResolvedValue(buildClass());
    mockedSubject.findCategoryById.mockResolvedValue(null);

    await expect(
      createLesson(
        { categoryId: "11111111-1111-1111-1111-111111111111", classId: "class-1", title: "Materi" },
        teacher,
        context,
      ),
    ).rejects.toMatchObject({ code: "BAD_REQUEST", statusCode: 400 });
    expect(mockedSubject.findCategoryById).toHaveBeenCalledWith(
      "11111111-1111-1111-1111-111111111111",
    );
    expect(mocked.createLesson).not.toHaveBeenCalled();
  });

  it("creates a lesson when the referenced category exists", async () => {
    mockedClass.findClassById.mockResolvedValue(buildClass());
    mockedSubject.findCategoryById.mockResolvedValue({
      createdAt: now,
      description: null,
      id: "category-1",
      name: "Aljabar",
      topicId: "topic-1",
      updatedAt: now,
    });
    mocked.createLesson.mockResolvedValue(buildLessonRecord({ categoryId: "category-1" }));

    const result = await createLesson(
      { categoryId: "category-1", classId: "class-1", title: "Materi" },
      teacher,
      context,
    );

    expect(mockedSubject.findCategoryById).toHaveBeenCalledWith("category-1");
    expect(result.categoryId).toBe("category-1");
    expect(mocked.createLesson).toHaveBeenCalled();
  });
});

describe("addSection", () => {
  it("appends a section for the owning teacher", async () => {
    mocked.findLessonById.mockResolvedValue(buildLessonRecord());
    mocked.addSection.mockResolvedValue({
      content: null,
      id: "section-9",
      position: 0,
      resources: [],
      title: "Video",
      type: "VIDEO",
    });

    const result = await addSection(
      "lesson-1",
      { title: "Video", type: "VIDEO" },
      teacher,
      context,
    );

    expect(result.type).toBe("VIDEO");
    expect(mocked.addSection).toHaveBeenCalledWith(
      "lesson-1",
      expect.objectContaining({ type: "VIDEO" }),
    );
  });

  it("rejects a non-owner teacher", async () => {
    mocked.findLessonById.mockResolvedValue(buildLessonRecord({ teacherId: "teacher-1" }));
    mockedClass.findClassById.mockResolvedValue(buildClass({ teacherId: "teacher-1" }));

    await expect(
      addSection("lesson-1", { title: "Video", type: "VIDEO" }, otherTeacher, context),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(mocked.addSection).not.toHaveBeenCalled();
  });
});

describe("getLesson", () => {
  it("allows the owning teacher and does not touch progress", async () => {
    mocked.findLessonById.mockResolvedValue(buildLessonRecord());

    const result = await getLesson("lesson-1", teacher);

    expect(result.id).toBe("lesson-1");
    expect(result.viewerProgress).toBeNull();
    expect(mocked.touchLastViewed).not.toHaveBeenCalled();
  });

  it("allows an active member student and returns/updates their progress", async () => {
    mocked.findLessonById.mockResolvedValue(buildLessonRecord());
    mockedClass.findClassById.mockResolvedValue(buildClass());
    mockedClass.findMembership.mockResolvedValue(buildMembership({ status: "ACTIVE" }));
    mocked.touchLastViewed.mockResolvedValue({
      completed: false,
      completedAt: null,
      createdAt: now,
      id: "progress-1",
      lastViewedAt: now,
      lessonId: "lesson-1",
      studentId: "student-1",
      updatedAt: now,
    });

    const result = await getLesson("lesson-1", student);

    expect(mocked.touchLastViewed).toHaveBeenCalledWith("lesson-1", "student-1");
    expect(result.viewerProgress).toEqual({
      completed: false,
      completedAt: null,
      lastViewedAt: now.toISOString(),
    });
  });

  it("rejects a non-member with FORBIDDEN", async () => {
    mocked.findLessonById.mockResolvedValue(buildLessonRecord());
    mockedClass.findClassById.mockResolvedValue(buildClass());
    mockedClass.findMembership.mockResolvedValue(null);

    await expect(getLesson("lesson-1", student)).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(mocked.touchLastViewed).not.toHaveBeenCalled();
  });

  it("rejects a member whose membership is not ACTIVE", async () => {
    mocked.findLessonById.mockResolvedValue(buildLessonRecord());
    mockedClass.findClassById.mockResolvedValue(buildClass());
    mockedClass.findMembership.mockResolvedValue(buildMembership({ status: "REMOVED" }));

    await expect(getLesson("lesson-1", student)).rejects.toMatchObject({ code: "FORBIDDEN" });
  });
});

describe("listClassLessons", () => {
  it("allows an active member student to list lessons", async () => {
    mockedClass.findClassById.mockResolvedValue(buildClass());
    mockedClass.findMembership.mockResolvedValue(buildMembership({ status: "ACTIVE" }));
    mocked.listLessonsForClass.mockResolvedValue([buildLessonRecord()]);

    const result = await listClassLessons("class-1", student);

    expect(result).toHaveLength(1);
  });

  it("rejects a non-member with FORBIDDEN", async () => {
    mockedClass.findClassById.mockResolvedValue(buildClass());
    mockedClass.findMembership.mockResolvedValue(null);

    await expect(listClassLessons("class-1", student)).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(mocked.listLessonsForClass).not.toHaveBeenCalled();
  });
});

describe("recordProgress", () => {
  function buildProgress(
    overrides: Partial<Awaited<ReturnType<typeof repository.upsertProgress>>> = {},
  ) {
    return {
      completed: true,
      completedAt: now,
      createdAt: now,
      id: "progress-1",
      lastViewedAt: now,
      lessonId: "lesson-1",
      studentId: "student-1",
      updatedAt: now,
      ...overrides,
    } as Awaited<ReturnType<typeof repository.upsertProgress>>;
  }

  it("marks completion with completedAt set for an active member", async () => {
    mocked.findLessonSummary.mockResolvedValue(buildLessonRecord());
    mockedClass.findMembership.mockResolvedValue(buildMembership({ status: "ACTIVE" }));
    mockedClass.findClassById.mockResolvedValue(buildClass());
    mocked.findProgress.mockResolvedValue(null);
    const completedAt = new Date("2026-02-02T00:00:00.000Z");
    mocked.upsertProgress.mockResolvedValue(
      buildProgress({ completed: true, completedAt, lastViewedAt: completedAt }),
    );

    const result = await recordProgress("lesson-1", { completed: true }, student, context);

    expect(mocked.upsertProgress).toHaveBeenCalledWith(
      "lesson-1",
      "student-1",
      true,
      expect.any(Date),
    );
    expect(result.completed).toBe(true);
    expect(result.completedAt).toBe(completedAt.toISOString());
    expect(mocked.recordAuditLog).toHaveBeenCalledWith(
      expect.objectContaining({ action: "lesson.progress" }),
    );
  });

  it("preserves the original completedAt when a completed lesson is marked incomplete", async () => {
    const originalCompletedAt = new Date("2026-02-02T00:00:00.000Z");
    mocked.findLessonSummary.mockResolvedValue(buildLessonRecord());
    mockedClass.findMembership.mockResolvedValue(buildMembership({ status: "ACTIVE" }));
    mockedClass.findClassById.mockResolvedValue(buildClass());
    mocked.findProgress.mockResolvedValue(
      buildProgress({ completed: true, completedAt: originalCompletedAt }),
    );
    mocked.upsertProgress.mockImplementation(async (lessonId, studentId, completed, completedAt) =>
      buildProgress({ completed, completedAt }),
    );

    const result = await recordProgress("lesson-1", { completed: false }, student, context);

    // Sticky completion: the flag flips but the original timestamp is retained.
    expect(mocked.upsertProgress).toHaveBeenCalledWith(
      "lesson-1",
      "student-1",
      false,
      originalCompletedAt,
    );
    expect(result.completed).toBe(false);
    expect(result.completedAt).toBe(originalCompletedAt.toISOString());
  });

  it("rejects a non-member with FORBIDDEN", async () => {
    mocked.findLessonSummary.mockResolvedValue(buildLessonRecord());
    mockedClass.findMembership.mockResolvedValue(null);

    await expect(
      recordProgress("lesson-1", { completed: true }, student, context),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(mocked.upsertProgress).not.toHaveBeenCalled();
  });

  it("rejects progress writes against an archived class with FORBIDDEN", async () => {
    mocked.findLessonSummary.mockResolvedValue(buildLessonRecord());
    mockedClass.findMembership.mockResolvedValue(buildMembership({ status: "ACTIVE" }));
    mockedClass.findClassById.mockResolvedValue(buildClass({ status: "ARCHIVED" }));

    await expect(
      recordProgress("lesson-1", { completed: true }, student, context),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(mocked.upsertProgress).not.toHaveBeenCalled();
  });
});
