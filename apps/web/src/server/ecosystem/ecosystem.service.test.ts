import type { AuthenticatedUser } from "@belajargratis/shared-types";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { notifyMany } from "../notification";
import * as repository from "./ecosystem.repository";
import {
  getAttendanceSummary,
  listAuditLog,
  postAnnouncement,
  replyToThread,
  setFeatureFlag,
} from "./ecosystem.service";

vi.mock("./ecosystem.repository", () => ({
  classReportCounts: vi.fn(),
  createAnnouncement: vi.fn(),
  createPost: vi.fn(),
  findClassById: vi.fn(),
  findThreadById: vi.fn(),
  listActiveMembers: vi.fn(),
  listAttendanceForStudent: vi.fn(),
  listAuditLogs: vi.fn(),
  upsertFlag: vi.fn(),
}));

vi.mock("../notification", () => ({ notifyMany: vi.fn() }));

const mocked = vi.mocked(repository);
const mockedNotify = vi.mocked(notifyMany);

function user(overrides: Partial<AuthenticatedUser>): AuthenticatedUser {
  return {
    displayName: "U",
    email: "u@x.id",
    id: "u-1",
    role: "TEACHER",
    status: "ACTIVE",
    ...overrides,
  };
}
const teacher = user({ id: "t-1", role: "TEACHER" });
const student = user({ id: "s-1", role: "STUDENT" });
const admin = user({ id: "a-1", role: "ADMIN" });

beforeEach(() => {
  vi.resetAllMocks();
});

describe("postAnnouncement — integrated notification", () => {
  it("creates the announcement and notifies active class members", async () => {
    mocked.findClassById.mockResolvedValue({ id: "c-1", teacherId: "t-1" } as never);
    mocked.createAnnouncement.mockResolvedValue({
      body: "b",
      classId: "c-1",
      createdAt: new Date(),
      id: "an-1",
      pinned: false,
      title: "Hi",
    } as never);
    mocked.listActiveMembers.mockResolvedValue([
      {
        displayName: "A",
        email: "a@x",
        joinedAt: new Date(),
        membershipId: "m1",
        status: "ACTIVE",
        studentId: "s-1",
      },
    ] as never);

    await postAnnouncement({ body: "b", classId: "c-1", title: "Hi" }, teacher);
    expect(mockedNotify).toHaveBeenCalledWith(
      ["s-1"],
      expect.objectContaining({ dedupeKey: "announcement:an-1", type: "ANNOUNCEMENT" }),
    );
  });

  it("forbids a teacher who does not own the class", async () => {
    mocked.findClassById.mockResolvedValue({ id: "c-1", teacherId: "other" } as never);
    await expect(
      postAnnouncement({ body: "b", classId: "c-1", title: "Hi" }, teacher),
    ).rejects.toMatchObject({
      code: "FORBIDDEN",
    });
  });
});

describe("replyToThread — integrated notification", () => {
  it("notifies other class members but not the author", async () => {
    mocked.findThreadById.mockResolvedValue({
      classId: "c-1",
      id: "th-1",
      title: "Topic",
    } as never);
    mocked.findClassById.mockResolvedValue({ id: "c-1", teacherId: "t-9" } as never);
    mocked.listActiveMembers.mockResolvedValue([
      {
        displayName: "S1",
        email: "s1@x",
        joinedAt: new Date(),
        membershipId: "m1",
        status: "ACTIVE",
        studentId: "s-1",
      },
      {
        displayName: "S2",
        email: "s2@x",
        joinedAt: new Date(),
        membershipId: "m2",
        status: "ACTIVE",
        studentId: "s-2",
      },
    ] as never);
    mocked.createPost.mockResolvedValue({
      authorId: "s-1",
      body: "hi",
      createdAt: new Date(),
      id: "p-1",
      threadId: "th-1",
    } as never);

    await replyToThread("th-1", "hi", student);
    expect(mockedNotify).toHaveBeenCalledWith(
      ["s-2"],
      expect.objectContaining({ type: "DISCUSSION_REPLY" }),
    );
  });
});

describe("getAttendanceSummary — feeds student & parent view", () => {
  it("computes attendance rate from records", async () => {
    mocked.listAttendanceForStudent.mockResolvedValue([
      { session: { classId: "c-1", date: new Date() }, status: "PRESENT" },
      { session: { classId: "c-1", date: new Date() }, status: "LATE" },
      { session: { classId: "c-1", date: new Date() }, status: "ABSENT" },
      { session: { classId: "c-1", date: new Date() }, status: "EXCUSED" },
    ] as never);
    const summary = await getAttendanceSummary("s-1");
    expect(summary.total).toBe(4);
    expect(summary.present).toBe(1);
    // present + late attended = 2 of 4 = 50%
    expect(summary.rate).toBe(50);
  });
});

describe("feature flags & audit — admin gated", () => {
  it("forbids a non-admin from setting a feature flag", async () => {
    await expect(
      setFeatureFlag({ enabled: true, key: "feature.x" }, teacher),
    ).rejects.toMatchObject({
      code: "FORBIDDEN",
    });
  });

  it("lets an admin set a feature flag", async () => {
    mocked.upsertFlag.mockResolvedValue({
      description: null,
      enabled: true,
      id: "f1",
      key: "feature.x",
    } as never);
    await expect(setFeatureFlag({ enabled: true, key: "feature.x" }, admin)).resolves.toMatchObject(
      { key: "feature.x" },
    );
  });

  it("forbids a non-admin from reading the audit log", async () => {
    await expect(listAuditLog(teacher)).rejects.toMatchObject({ code: "FORBIDDEN" });
  });
});
