import type { AuthenticatedUser } from "@belajargratis/shared-types";
import { beforeEach, describe, expect, it, vi } from "vitest";

import * as repository from "./analytics.repository";
import {
  getAdminAnalytics,
  getParentAnalytics,
  getStudentAnalytics,
  getTeacherClassAnalytics,
} from "./analytics.service";

vi.mock("./analytics.repository", () => ({
  adminCounts: vi.fn(),
  assignmentCompletionForStudent: vi.fn(),
  displayNamesByIds: vi.fn(),
  findClassById: vi.fn(),
  lessonCompletionForStudent: vi.fn(),
  listActiveStudentIds: vi.fn(),
  listAnswerOutcomesForQuizzes: vi.fn(),
  listAnswerOutcomesForStudent: vi.fn(),
  listChildrenForParent: vi.fn(),
  listGradedAttemptsForQuizzes: vi.fn(),
  listGradedAttemptsForStudent: vi.fn(),
  listGradedAttemptsSince: vi.fn(),
  listLedgerForStudent: vi.fn(),
  listPlatformActivitySince: vi.fn(),
  listQuizIdsForClasses: vi.fn(),
  listTeacherClassIds: vi.fn(),
}));

const mocked = vi.mocked(repository);

function user(overrides: Partial<AuthenticatedUser>): AuthenticatedUser {
  return {
    displayName: "User",
    email: "user@sekolah.id",
    id: "u-1",
    role: "STUDENT",
    status: "ACTIVE",
    ...overrides,
  };
}

const teacher = user({ id: "t-1", role: "TEACHER" });
const student = user({ id: "s-1", role: "STUDENT" });
const admin = user({ id: "a-1", role: "ADMIN" });
const parent = user({ id: "p-1", role: "PARENT" });

beforeEach(() => {
  vi.resetAllMocks();
});

describe("teacher analytics — authorization", () => {
  it("forbids a teacher who does not own the class", async () => {
    mocked.findClassById.mockResolvedValue({ id: "c-1", teacherId: "someone-else" } as never);
    await expect(getTeacherClassAnalytics("c-1", teacher)).rejects.toMatchObject({
      code: "FORBIDDEN",
    });
    expect(mocked.listGradedAttemptsForQuizzes).not.toHaveBeenCalled();
  });

  it("404s for a missing class", async () => {
    mocked.findClassById.mockResolvedValue(null);
    await expect(getTeacherClassAnalytics("c-x", teacher)).rejects.toMatchObject({
      code: "NOT_FOUND",
    });
  });

  it("computes real metrics for an owned class", async () => {
    mocked.findClassById.mockResolvedValue({ id: "c-1", teacherId: "t-1" } as never);
    mocked.listActiveStudentIds.mockResolvedValue(["s-1", "s-2"]);
    mocked.listQuizIdsForClasses.mockResolvedValue(["q-1"]);
    mocked.listGradedAttemptsForQuizzes.mockResolvedValue([
      {
        maxScore: 10,
        quizId: "q-1",
        score: 8,
        startedAt: new Date(0),
        studentId: "s-1",
        submittedAt: new Date(60_000),
      },
      {
        maxScore: 10,
        quizId: "q-1",
        score: 4,
        startedAt: new Date(0),
        studentId: "s-2",
        submittedAt: new Date(60_000),
      },
    ]);
    mocked.listAnswerOutcomesForQuizzes.mockResolvedValue([
      {
        isCorrect: true,
        prompt: "Q1",
        quizQuestionId: "qq-1",
        scored: true,
        topicId: "t",
        topicName: "Aljabar",
      },
      {
        isCorrect: false,
        prompt: "Q1",
        quizQuestionId: "qq-1",
        scored: true,
        topicId: "t",
        topicName: "Aljabar",
      },
    ]);
    mocked.lessonCompletionForStudent.mockResolvedValue({ completed: 1, total: 2 });
    mocked.displayNamesByIds.mockResolvedValue(
      new Map([
        ["s-1", "Ani"],
        ["s-2", "Budi"],
      ]),
    );

    const dto = await getTeacherClassAnalytics("c-1", teacher);
    expect(dto.averageScore).toBe(60); // (80 + 40) / 2
    expect(dto.questionAccuracy[0]?.accuracy).toBe(50);
    expect(dto.studentEngagement).toBe(100); // both students have attempts
  });

  it("allows an admin to view any class", async () => {
    mocked.findClassById.mockResolvedValue({ id: "c-1", teacherId: "t-1" } as never);
    mocked.listActiveStudentIds.mockResolvedValue([]);
    mocked.listQuizIdsForClasses.mockResolvedValue([]);
    mocked.listGradedAttemptsForQuizzes.mockResolvedValue([]);
    mocked.listAnswerOutcomesForQuizzes.mockResolvedValue([]);
    mocked.displayNamesByIds.mockResolvedValue(new Map());
    await expect(getTeacherClassAnalytics("c-1", admin)).resolves.toBeDefined();
  });
});

describe("student analytics — authorization", () => {
  it("forbids a student from viewing another student", async () => {
    await expect(getStudentAnalytics("s-2", student)).rejects.toMatchObject({ code: "FORBIDDEN" });
  });

  it("lets a student view their own analytics", async () => {
    mocked.listGradedAttemptsForStudent.mockResolvedValue([
      {
        maxScore: 10,
        quizId: "q-1",
        score: 9,
        startedAt: new Date(0),
        studentId: "s-1",
        submittedAt: new Date(30_000),
      },
    ]);
    mocked.listAnswerOutcomesForStudent.mockResolvedValue([
      {
        isCorrect: true,
        prompt: "Q1",
        quizQuestionId: "qq-1",
        scored: true,
        topicId: "t",
        topicName: "Aljabar",
      },
    ]);
    mocked.listLedgerForStudent.mockResolvedValue([]);

    const dto = await getStudentAnalytics("s-1", student);
    expect(dto.accuracy).toBe(100);
    expect(dto.averageResponseSeconds).toBe(30);
    expect(dto.topicMastery[0]?.topicName).toBe("Aljabar");
  });

  it("forbids a teacher from viewing a student outside their classes", async () => {
    mocked.listTeacherClassIds.mockResolvedValue(["c-1"]);
    mocked.listActiveStudentIds.mockResolvedValue(["s-9"]);
    await expect(getStudentAnalytics("s-1", teacher)).rejects.toMatchObject({ code: "FORBIDDEN" });
  });

  it("lets a teacher view a student in one of their classes", async () => {
    mocked.listTeacherClassIds.mockResolvedValue(["c-1"]);
    mocked.listActiveStudentIds.mockResolvedValue(["s-1"]);
    mocked.listGradedAttemptsForStudent.mockResolvedValue([]);
    mocked.listAnswerOutcomesForStudent.mockResolvedValue([]);
    mocked.listLedgerForStudent.mockResolvedValue([]);
    await expect(getStudentAnalytics("s-1", teacher)).resolves.toBeDefined();
  });

  it("forbids a parent from viewing a non-linked child", async () => {
    mocked.listChildrenForParent.mockResolvedValue([]);
    await expect(getStudentAnalytics("s-1", parent)).rejects.toMatchObject({ code: "FORBIDDEN" });
  });
});

describe("parent analytics", () => {
  it("returns an honest no-linked-children state", async () => {
    mocked.listChildrenForParent.mockResolvedValue([]);
    const dto = await getParentAnalytics(parent);
    expect(dto).toEqual({ children: [], noLinkedChildren: true });
  });
});

describe("admin analytics — authorization", () => {
  it("forbids a non-admin", async () => {
    await expect(getAdminAnalytics(teacher)).rejects.toMatchObject({ code: "FORBIDDEN" });
  });

  it("returns aggregated platform metrics for an admin", async () => {
    mocked.adminCounts.mockResolvedValue({
      activeSessions: 12,
      classes: 4,
      publishedQuizzes: 7,
      totalUsers: 30,
    });
    mocked.listGradedAttemptsSince.mockResolvedValue([]);
    mocked.listPlatformActivitySince.mockResolvedValue([]);

    const dto = await getAdminAnalytics(admin);
    expect(dto.activeUsers).toBe(12);
    expect(dto.classes).toBe(4);
    expect(dto.quizzes).toBe(7);
  });
});
