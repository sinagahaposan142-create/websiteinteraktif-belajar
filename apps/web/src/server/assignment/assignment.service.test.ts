import type { AuthenticatedUser } from "@belajargratis/shared-types";
import { beforeEach, describe, expect, it, vi } from "vitest";

import * as repository from "./assignment.repository";
import {
  createAssignment,
  getSubmissionStatus,
  listClassAssignments,
  publishAssignment,
  scheduleAssignment,
  submitAssignment,
  updateAssignment,
} from "./assignment.service";

vi.mock("./assignment.repository", () => ({
  createAssignment: vi.fn(),
  createSubmission: vi.fn(),
  findAssignmentById: vi.fn(),
  findClassById: vi.fn(),
  findMembership: vi.fn(),
  findSubmission: vi.fn(),
  listAssignmentsForClass: vi.fn(),
  listSubmissionsForAssignment: vi.fn(),
  recordAuditLog: vi.fn(),
  setAssignmentSchedule: vi.fn(),
  setAssignmentStatus: vi.fn(),
  updateAssignment: vi.fn(),
}));

const mocked = vi.mocked(repository);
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
  overrides: Partial<NonNullable<Awaited<ReturnType<typeof repository.findClassById>>>> = {},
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
  } as NonNullable<Awaited<ReturnType<typeof repository.findClassById>>>;
}

function buildMembership(
  overrides: Partial<NonNullable<Awaited<ReturnType<typeof repository.findMembership>>>> = {},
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
  } as NonNullable<Awaited<ReturnType<typeof repository.findMembership>>>;
}

function buildAssignment(overrides: Partial<repository.AssignmentRecord> = {}) {
  return {
    classId: "class-1",
    createdAt: now,
    description: null,
    dueAt: null,
    id: "assignment-1",
    scheduledAt: null,
    status: "DRAFT",
    teacherId: "teacher-1",
    title: "Latihan Aljabar",
    updatedAt: now,
    ...overrides,
  } as repository.AssignmentRecord;
}

function buildSubmission(overrides: Partial<repository.SubmissionRecord> = {}) {
  return {
    assignmentId: "assignment-1",
    content: "jawaban",
    grade: null,
    id: "submission-1",
    status: "SUBMITTED",
    studentId: "student-1",
    submittedAt: now,
    ...overrides,
  } as repository.SubmissionRecord;
}

beforeEach(() => {
  // resetAllMocks (not just clearAllMocks) so mockResolvedValue implementations
  // set by one test never leak into the next; each test declares the exact
  // repository responses it needs.
  vi.resetAllMocks();
});

describe("createAssignment", () => {
  it("rejects a teacher who does not own the target class with FORBIDDEN", async () => {
    mocked.findClassById.mockResolvedValue(buildClass({ teacherId: "teacher-1" }));

    await expect(
      createAssignment(
        { classId: "class-1", status: "DRAFT", title: "Tugas" },
        otherTeacher,
        context,
      ),
    ).rejects.toMatchObject({ code: "FORBIDDEN", statusCode: 403 });
    expect(mocked.createAssignment).not.toHaveBeenCalled();
  });

  it("creates the assignment and audits for the owning teacher", async () => {
    mocked.findClassById.mockResolvedValue(buildClass());
    mocked.createAssignment.mockImplementation(async (input) =>
      buildAssignment({ status: input.status, title: input.title }),
    );

    const result = await createAssignment(
      { classId: "class-1", status: "DRAFT", title: "Latihan Aljabar" },
      teacher,
      context,
    );

    expect(mocked.createAssignment).toHaveBeenCalledWith(
      expect.objectContaining({
        classId: "class-1",
        teacherId: "teacher-1",
        title: "Latihan Aljabar",
      }),
    );
    expect(result.title).toBe("Latihan Aljabar");
    expect(mocked.recordAuditLog).toHaveBeenCalledWith(
      expect.objectContaining({ action: "assignment.create" }),
    );
  });
});

describe("scheduleAssignment", () => {
  it("sets SCHEDULED and scheduledAt for the owning teacher", async () => {
    mocked.findAssignmentById.mockResolvedValue(buildAssignment());
    const scheduledAt = new Date("2026-03-01T00:00:00.000Z");
    mocked.setAssignmentSchedule.mockResolvedValue(
      buildAssignment({ scheduledAt, status: "SCHEDULED" }),
    );

    const result = await scheduleAssignment("assignment-1", { scheduledAt }, teacher, context);

    expect(mocked.setAssignmentSchedule).toHaveBeenCalledWith(
      "assignment-1",
      scheduledAt,
      "SCHEDULED",
    );
    expect(result.status).toBe("SCHEDULED");
    expect(result.scheduledAt).toBe(scheduledAt.toISOString());
    expect(mocked.recordAuditLog).toHaveBeenCalledWith(
      expect.objectContaining({ action: "assignment.schedule" }),
    );
  });

  it("rejects a non-owner teacher with FORBIDDEN", async () => {
    mocked.findAssignmentById.mockResolvedValue(buildAssignment({ teacherId: "teacher-1" }));
    mocked.findClassById.mockResolvedValue(buildClass({ teacherId: "teacher-1" }));

    await expect(
      scheduleAssignment("assignment-1", { scheduledAt: now }, otherTeacher, context),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(mocked.setAssignmentSchedule).not.toHaveBeenCalled();
  });
});

describe("updateAssignment (set deadline)", () => {
  it("updates the deadline via dueAt for the owning teacher", async () => {
    mocked.findAssignmentById.mockResolvedValue(buildAssignment());
    const dueAt = new Date("2026-04-01T00:00:00.000Z");
    mocked.updateAssignment.mockResolvedValue(buildAssignment({ dueAt }));

    const result = await updateAssignment("assignment-1", { dueAt }, teacher, context);

    expect(mocked.updateAssignment).toHaveBeenCalledWith(
      "assignment-1",
      expect.objectContaining({ dueAt }),
    );
    expect(result.dueAt).toBe(dueAt.toISOString());
  });

  it("rejects a non-owner teacher with FORBIDDEN", async () => {
    mocked.findAssignmentById.mockResolvedValue(buildAssignment({ teacherId: "teacher-1" }));
    mocked.findClassById.mockResolvedValue(buildClass({ teacherId: "teacher-1" }));

    await expect(
      updateAssignment("assignment-1", { dueAt: now }, otherTeacher, context),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(mocked.updateAssignment).not.toHaveBeenCalled();
  });
});

describe("publishAssignment", () => {
  it("sets PUBLISHED for the owning teacher and audits", async () => {
    mocked.findAssignmentById.mockResolvedValue(buildAssignment({ status: "SCHEDULED" }));
    mocked.setAssignmentStatus.mockResolvedValue(buildAssignment({ status: "PUBLISHED" }));

    const result = await publishAssignment("assignment-1", teacher, context);

    expect(mocked.setAssignmentStatus).toHaveBeenCalledWith("assignment-1", "PUBLISHED");
    expect(result.status).toBe("PUBLISHED");
    expect(mocked.recordAuditLog).toHaveBeenCalledWith(
      expect.objectContaining({ action: "assignment.publish" }),
    );
  });
});

describe("listClassAssignments", () => {
  it("shows all assignments (including DRAFT) to the owning teacher", async () => {
    mocked.findClassById.mockResolvedValue(buildClass());
    mocked.listAssignmentsForClass.mockResolvedValue([
      buildAssignment({ status: "DRAFT" }),
      buildAssignment({ id: "assignment-2", status: "PUBLISHED" }),
    ]);

    const result = await listClassAssignments("class-1", teacher);

    // Owner query passes no status filter -> all assignments returned.
    expect(mocked.listAssignmentsForClass).toHaveBeenCalledWith("class-1");
    expect(result).toHaveLength(2);
  });

  it("hides DRAFT assignments from an active member student", async () => {
    mocked.findClassById.mockResolvedValue(buildClass());
    mocked.findMembership.mockResolvedValue(buildMembership({ status: "ACTIVE" }));
    mocked.listAssignmentsForClass.mockResolvedValue([
      buildAssignment({ id: "assignment-2", status: "PUBLISHED" }),
    ]);

    const result = await listClassAssignments("class-1", student);

    // Student query is constrained to visible statuses only.
    expect(mocked.listAssignmentsForClass).toHaveBeenCalledWith("class-1", [
      "SCHEDULED",
      "PUBLISHED",
    ]);
    expect(result).toHaveLength(1);
    expect(result[0]?.status).toBe("PUBLISHED");
  });

  it("rejects a non-member with FORBIDDEN", async () => {
    mocked.findClassById.mockResolvedValue(buildClass());
    mocked.findMembership.mockResolvedValue(null);

    await expect(listClassAssignments("class-1", student)).rejects.toMatchObject({
      code: "FORBIDDEN",
    });
    expect(mocked.listAssignmentsForClass).not.toHaveBeenCalled();
  });
});

describe("submitAssignment", () => {
  it("succeeds for an active member on a PUBLISHED assignment", async () => {
    mocked.findAssignmentById.mockResolvedValue(buildAssignment({ status: "PUBLISHED" }));
    mocked.findMembership.mockResolvedValue(buildMembership({ status: "ACTIVE" }));
    mocked.findSubmission.mockResolvedValue(null);
    mocked.createSubmission.mockResolvedValue(buildSubmission());

    const result = await submitAssignment("assignment-1", { content: "jawaban" }, student, context);

    expect(mocked.createSubmission).toHaveBeenCalledWith("assignment-1", "student-1", "jawaban");
    expect(result.status).toBe("SUBMITTED");
    expect(mocked.recordAuditLog).toHaveBeenCalledWith(
      expect.objectContaining({ action: "assignment.submit" }),
    );
  });

  it("rejects a non-member with FORBIDDEN", async () => {
    mocked.findAssignmentById.mockResolvedValue(buildAssignment({ status: "PUBLISHED" }));
    mocked.findMembership.mockResolvedValue(null);

    await expect(
      submitAssignment("assignment-1", { content: "jawaban" }, student, context),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(mocked.createSubmission).not.toHaveBeenCalled();
  });

  it("rejects a submission against an archived class with FORBIDDEN", async () => {
    mocked.findAssignmentById.mockResolvedValue(buildAssignment({ status: "PUBLISHED" }));
    mocked.findMembership.mockResolvedValue(buildMembership({ status: "ACTIVE" }));
    mocked.findClassById.mockResolvedValue(buildClass({ status: "ARCHIVED" }));

    await expect(
      submitAssignment("assignment-1", { content: "jawaban" }, student, context),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(mocked.createSubmission).not.toHaveBeenCalled();
  });

  it("rejects a submission after the deadline with a clear BAD_REQUEST", async () => {
    const dueAt = new Date("2020-01-01T00:00:00.000Z");
    mocked.findAssignmentById.mockResolvedValue(buildAssignment({ dueAt, status: "PUBLISHED" }));
    mocked.findMembership.mockResolvedValue(buildMembership({ status: "ACTIVE" }));

    await expect(
      submitAssignment("assignment-1", { content: "jawaban" }, student, context),
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
    expect(mocked.createSubmission).not.toHaveBeenCalled();
  });

  it("rejects submitting to an assignment that is not open yet", async () => {
    mocked.findAssignmentById.mockResolvedValue(buildAssignment({ status: "DRAFT" }));
    mocked.findMembership.mockResolvedValue(buildMembership({ status: "ACTIVE" }));

    await expect(
      submitAssignment("assignment-1", { content: "jawaban" }, student, context),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(mocked.createSubmission).not.toHaveBeenCalled();
  });

  it("rejects a duplicate submission with CONFLICT", async () => {
    mocked.findAssignmentById.mockResolvedValue(buildAssignment({ status: "PUBLISHED" }));
    mocked.findMembership.mockResolvedValue(buildMembership({ status: "ACTIVE" }));
    mocked.findSubmission.mockResolvedValue(buildSubmission());

    await expect(
      submitAssignment("assignment-1", { content: "jawaban" }, student, context),
    ).rejects.toMatchObject({ code: "CONFLICT", statusCode: 409 });
    expect(mocked.createSubmission).not.toHaveBeenCalled();
  });
});

describe("getSubmissionStatus", () => {
  it("returns the full submission list for the owning teacher", async () => {
    mocked.findAssignmentById.mockResolvedValue(buildAssignment());
    mocked.listSubmissionsForAssignment.mockResolvedValue([
      buildSubmission(),
      buildSubmission({ id: "submission-2", studentId: "student-2" }),
    ]);

    const result = await getSubmissionStatus("assignment-1", teacher);

    expect(mocked.listSubmissionsForAssignment).toHaveBeenCalledWith("assignment-1");
    expect(result.submissions).toHaveLength(2);
    expect(result.studentSubmission).toBeNull();
  });

  it("returns only the student's own submission for a member student", async () => {
    mocked.findAssignmentById.mockResolvedValue(buildAssignment({ status: "PUBLISHED" }));
    mocked.findMembership.mockResolvedValue(buildMembership({ status: "ACTIVE" }));
    mocked.findSubmission.mockResolvedValue(buildSubmission());

    const result = await getSubmissionStatus("assignment-1", student);

    expect(mocked.findSubmission).toHaveBeenCalledWith("assignment-1", "student-1");
    expect(mocked.listSubmissionsForAssignment).not.toHaveBeenCalled();
    expect(result.studentSubmission?.studentId).toBe("student-1");
    expect(result.submissions).toHaveLength(0);
  });
});
