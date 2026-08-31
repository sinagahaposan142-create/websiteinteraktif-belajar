import type { AuthenticatedUser } from "@belajargratis/shared-types";
import { beforeEach, describe, expect, it, vi } from "vitest";

import * as repository from "./class.repository";
import {
  addStudent,
  archiveClass,
  createClass,
  generateJoinQr,
  joinClass,
  leaveClass,
  listMembers,
  regenerateJoinCode,
  removeStudent,
  updateClass,
} from "./class.service";

vi.mock("@belajargratis/config", () => ({
  getServerEnv: () => ({ APP_URL: "https://belajar.test" }),
}));

vi.mock("./class.repository", () => ({
  createClass: vi.fn(),
  createMembership: vi.fn(),
  findClassById: vi.fn(),
  findClassByJoinCode: vi.fn(),
  findMembership: vi.fn(),
  findUserByEmail: vi.fn(),
  listActiveMembers: vi.fn(),
  listClassesForTeacher: vi.fn(),
  recordAuditLog: vi.fn(),
  setClassStatus: vi.fn(),
  setMembershipStatus: vi.fn(),
  updateClass: vi.fn(),
  updateJoinCode: vi.fn(),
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

const student: AuthenticatedUser = {
  displayName: "Siswa Ani",
  email: "ani@sekolah.id",
  id: "student-1",
  role: "STUDENT",
  status: "ACTIVE",
};

function buildClass(overrides: Partial<Awaited<ReturnType<typeof repository.findClassById>>> = {}) {
  return {
    allowSelfLeave: true,
    createdAt: new Date("2026-01-01T00:00:00.000Z"),
    description: null,
    id: "class-1",
    joinCode: "ABCDEFGH",
    name: "Kelas Matematika",
    status: "ACTIVE",
    teacherId: "teacher-1",
    updatedAt: new Date("2026-01-01T00:00:00.000Z"),
    ...overrides,
  } as NonNullable<Awaited<ReturnType<typeof repository.findClassById>>>;
}

function buildMembership(
  overrides: Partial<Awaited<ReturnType<typeof repository.findMembership>>> = {},
) {
  return {
    classId: "class-1",
    createdAt: new Date("2026-01-01T00:00:00.000Z"),
    id: "membership-1",
    joinedAt: new Date("2026-01-01T00:00:00.000Z"),
    status: "ACTIVE",
    studentId: "student-1",
    updatedAt: new Date("2026-01-01T00:00:00.000Z"),
    ...overrides,
  } as NonNullable<Awaited<ReturnType<typeof repository.findMembership>>>;
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe("createClass", () => {
  it("generates a unique join code, persists the class, and audits", async () => {
    mocked.findClassByJoinCode.mockResolvedValue(null);
    mocked.createClass.mockImplementation(async (input) =>
      buildClass({ joinCode: input.joinCode, name: input.name }),
    );

    const result = await createClass({ name: "Kelas IPA" }, teacher, context);

    const created = mocked.createClass.mock.calls[0]?.[0];
    expect(created?.teacherId).toBe("teacher-1");
    expect(created?.joinCode).toMatch(/^[A-HJ-NP-Z2-9]{8}$/);
    expect(result.joinCode).toBe(created?.joinCode);
    expect(mocked.recordAuditLog).toHaveBeenCalledWith(
      expect.objectContaining({ action: "class.create", actorId: "teacher-1" }),
    );
  });

  it("retries when the first generated join code collides", async () => {
    mocked.findClassByJoinCode.mockResolvedValueOnce(buildClass()).mockResolvedValue(null);
    mocked.createClass.mockImplementation(async (input) =>
      buildClass({ joinCode: input.joinCode }),
    );

    await createClass({ name: "Kelas IPA" }, teacher, context);

    expect(mocked.findClassByJoinCode).toHaveBeenCalledTimes(2);
  });
});

describe("updateClass", () => {
  it("rejects a teacher who does not own the class with FORBIDDEN", async () => {
    mocked.findClassById.mockResolvedValue(buildClass({ teacherId: "other-teacher" }));

    await expect(updateClass("class-1", { name: "Baru" }, teacher, context)).rejects.toMatchObject({
      code: "FORBIDDEN",
      statusCode: 403,
    });
    expect(mocked.updateClass).not.toHaveBeenCalled();
  });

  it("updates the class for the owning teacher and audits", async () => {
    mocked.findClassById.mockResolvedValue(buildClass());
    mocked.updateClass.mockResolvedValue(buildClass({ name: "Kelas Fisika" }));

    const result = await updateClass("class-1", { name: "Kelas Fisika" }, teacher, context);

    expect(result.name).toBe("Kelas Fisika");
    expect(mocked.updateClass).toHaveBeenCalledWith(
      "class-1",
      expect.objectContaining({ name: "Kelas Fisika" }),
    );
    expect(mocked.recordAuditLog).toHaveBeenCalledWith(
      expect.objectContaining({ action: "class.update" }),
    );
  });
});

describe("archiveClass", () => {
  it("sets status to ARCHIVED for the owner", async () => {
    mocked.findClassById.mockResolvedValue(buildClass());
    mocked.setClassStatus.mockResolvedValue(buildClass({ status: "ARCHIVED" }));

    const result = await archiveClass("class-1", teacher, context);

    expect(mocked.setClassStatus).toHaveBeenCalledWith("class-1", "ARCHIVED");
    expect(result.status).toBe("ARCHIVED");
  });

  it("rejects a non-owner", async () => {
    mocked.findClassById.mockResolvedValue(buildClass({ teacherId: "other" }));
    await expect(archiveClass("class-1", teacher, context)).rejects.toMatchObject({
      code: "FORBIDDEN",
    });
    expect(mocked.setClassStatus).not.toHaveBeenCalled();
  });
});

describe("regenerateJoinCode", () => {
  it("issues a new code for the owner and audits", async () => {
    mocked.findClassById.mockResolvedValue(buildClass({ joinCode: "OLDCODE1" }));
    mocked.findClassByJoinCode.mockResolvedValue(null);
    mocked.updateJoinCode.mockImplementation(async (_id, joinCode) => buildClass({ joinCode }));

    const result = await regenerateJoinCode("class-1", teacher, context);

    const newCode = mocked.updateJoinCode.mock.calls[0]?.[1];
    expect(newCode).toMatch(/^[A-HJ-NP-Z2-9]{8}$/);
    expect(result.joinCode).toBe(newCode);
    expect(mocked.recordAuditLog).toHaveBeenCalledWith(
      expect.objectContaining({ action: "class.join_code.regenerate" }),
    );
  });
});

describe("generateJoinQr", () => {
  it("returns a payload embedding the join code for the owner", async () => {
    mocked.findClassById.mockResolvedValue(buildClass({ joinCode: "ABCDEFGH" }));

    const result = await generateJoinQr("class-1", teacher);

    expect(result.joinCode).toBe("ABCDEFGH");
    expect(result.joinUrl).toContain("ABCDEFGH");
    expect(result.joinUrl).toBe("https://belajar.test/classes/join?code=ABCDEFGH");
    expect(result.qr.startsWith("<svg")).toBe(true);
  });

  it("rejects a non-owner", async () => {
    mocked.findClassById.mockResolvedValue(buildClass({ teacherId: "other" }));
    await expect(generateJoinQr("class-1", teacher)).rejects.toMatchObject({ code: "FORBIDDEN" });
  });
});

describe("addStudent", () => {
  it("enrolls a student by email and audits", async () => {
    mocked.findClassById.mockResolvedValue(buildClass());
    mocked.findUserByEmail.mockResolvedValue({
      displayName: "Siswa Ani",
      email: "ani@sekolah.id",
      id: "student-1",
      role: "STUDENT",
      status: "ACTIVE",
    });
    mocked.findMembership.mockResolvedValue(null);
    mocked.createMembership.mockResolvedValue(buildMembership());

    const result = await addStudent("class-1", { email: "ani@sekolah.id" }, teacher, context);

    expect(result.studentId).toBe("student-1");
    expect(mocked.createMembership).toHaveBeenCalledWith("class-1", "student-1");
    expect(mocked.recordAuditLog).toHaveBeenCalledWith(
      expect.objectContaining({ action: "class.member.add" }),
    );
  });

  it("rejects a non-student account with BAD_REQUEST", async () => {
    mocked.findClassById.mockResolvedValue(buildClass());
    mocked.findUserByEmail.mockResolvedValue({
      displayName: "Guru Lain",
      email: "lain@sekolah.id",
      id: "teacher-2",
      role: "TEACHER",
      status: "ACTIVE",
    });

    await expect(
      addStudent("class-1", { email: "lain@sekolah.id" }, teacher, context),
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
    expect(mocked.createMembership).not.toHaveBeenCalled();
  });

  it("rejects a duplicate active enrollment with CONFLICT", async () => {
    mocked.findClassById.mockResolvedValue(buildClass());
    mocked.findUserByEmail.mockResolvedValue({
      displayName: "Siswa Ani",
      email: "ani@sekolah.id",
      id: "student-1",
      role: "STUDENT",
      status: "ACTIVE",
    });
    mocked.findMembership.mockResolvedValue(buildMembership({ status: "ACTIVE" }));

    await expect(
      addStudent("class-1", { email: "ani@sekolah.id" }, teacher, context),
    ).rejects.toMatchObject({ code: "CONFLICT" });
  });

  it("reactivates a previously removed membership", async () => {
    mocked.findClassById.mockResolvedValue(buildClass());
    mocked.findUserByEmail.mockResolvedValue({
      displayName: "Siswa Ani",
      email: "ani@sekolah.id",
      id: "student-1",
      role: "STUDENT",
      status: "ACTIVE",
    });
    mocked.findMembership.mockResolvedValue(buildMembership({ status: "REMOVED" }));
    mocked.setMembershipStatus.mockResolvedValue(buildMembership({ status: "ACTIVE" }));

    await addStudent("class-1", { email: "ani@sekolah.id" }, teacher, context);

    expect(mocked.setMembershipStatus).toHaveBeenCalledWith("membership-1", "ACTIVE");
    expect(mocked.createMembership).not.toHaveBeenCalled();
  });
});

describe("removeStudent", () => {
  it("marks an active membership REMOVED and audits", async () => {
    mocked.findClassById.mockResolvedValue(buildClass());
    mocked.findMembership.mockResolvedValue(buildMembership({ status: "ACTIVE" }));

    await removeStudent("class-1", { studentId: "student-1" }, teacher, context);

    expect(mocked.setMembershipStatus).toHaveBeenCalledWith("membership-1", "REMOVED");
    expect(mocked.recordAuditLog).toHaveBeenCalledWith(
      expect.objectContaining({ action: "class.member.remove" }),
    );
  });

  it("returns NOT_FOUND when the student is not an active member", async () => {
    mocked.findClassById.mockResolvedValue(buildClass());
    mocked.findMembership.mockResolvedValue(null);

    await expect(
      removeStudent("class-1", { studentId: "student-1" }, teacher, context),
    ).rejects.toMatchObject({ code: "NOT_FOUND", statusCode: 404 });
    expect(mocked.setMembershipStatus).not.toHaveBeenCalled();
  });
});

describe("joinClass", () => {
  it("creates a membership from a valid code and audits", async () => {
    mocked.findClassByJoinCode.mockResolvedValue(buildClass());
    mocked.findMembership.mockResolvedValue(null);
    mocked.createMembership.mockResolvedValue(buildMembership());

    const result = await joinClass({ joinCode: "ABCDEFGH" }, student, context);

    expect(result.studentId).toBe("student-1");
    expect(mocked.createMembership).toHaveBeenCalledWith("class-1", "student-1");
    expect(mocked.recordAuditLog).toHaveBeenCalledWith(
      expect.objectContaining({ action: "class.member.join" }),
    );
  });

  it("rejects joining an archived class with NOT_FOUND", async () => {
    mocked.findClassByJoinCode.mockResolvedValue(buildClass({ status: "ARCHIVED" }));

    await expect(joinClass({ joinCode: "ABCDEFGH" }, student, context)).rejects.toMatchObject({
      code: "NOT_FOUND",
    });
    expect(mocked.createMembership).not.toHaveBeenCalled();
  });

  it("rejects a duplicate active membership with CONFLICT", async () => {
    mocked.findClassByJoinCode.mockResolvedValue(buildClass());
    mocked.findMembership.mockResolvedValue(buildMembership({ status: "ACTIVE" }));

    await expect(joinClass({ joinCode: "ABCDEFGH" }, student, context)).rejects.toMatchObject({
      code: "CONFLICT",
    });
  });
});

describe("leaveClass", () => {
  it("rejects with FORBIDDEN when the class does not allow self-leave", async () => {
    mocked.findClassById.mockResolvedValue(buildClass({ allowSelfLeave: false }));
    mocked.findMembership.mockResolvedValue(buildMembership({ status: "ACTIVE" }));

    await expect(leaveClass("class-1", student, context)).rejects.toMatchObject({
      code: "FORBIDDEN",
    });
    expect(mocked.setMembershipStatus).not.toHaveBeenCalled();
  });

  it("marks the membership LEFT when self-leave is allowed", async () => {
    mocked.findClassById.mockResolvedValue(buildClass({ allowSelfLeave: true }));
    mocked.findMembership.mockResolvedValue(buildMembership({ status: "ACTIVE" }));

    await leaveClass("class-1", student, context);

    expect(mocked.setMembershipStatus).toHaveBeenCalledWith("membership-1", "LEFT");
    expect(mocked.recordAuditLog).toHaveBeenCalledWith(
      expect.objectContaining({ action: "class.member.leave" }),
    );
  });
});

describe("listMembers", () => {
  it("allows the owning teacher to view members", async () => {
    mocked.findClassById.mockResolvedValue(buildClass());
    mocked.listActiveMembers.mockResolvedValue([
      {
        displayName: "Siswa Ani",
        email: "ani@sekolah.id",
        joinedAt: new Date("2026-01-01T00:00:00.000Z"),
        membershipId: "membership-1",
        status: "ACTIVE",
        studentId: "student-1",
      },
    ]);

    const result = await listMembers("class-1", teacher);

    expect(result).toHaveLength(1);
    expect(result[0]?.studentId).toBe("student-1");
    expect(mocked.findMembership).not.toHaveBeenCalled();
  });

  it("allows an active member student to view members", async () => {
    mocked.findClassById.mockResolvedValue(buildClass());
    mocked.findMembership.mockResolvedValue(buildMembership({ status: "ACTIVE" }));
    mocked.listActiveMembers.mockResolvedValue([]);

    const result = await listMembers("class-1", student);

    expect(result).toEqual([]);
    expect(mocked.findMembership).toHaveBeenCalledWith("class-1", "student-1");
  });

  it("rejects an outsider who is not owner or member", async () => {
    mocked.findClassById.mockResolvedValue(buildClass());
    mocked.findMembership.mockResolvedValue(null);

    await expect(listMembers("class-1", student)).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(mocked.listActiveMembers).not.toHaveBeenCalled();
  });
});
