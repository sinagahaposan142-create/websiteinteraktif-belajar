import type { AuthenticatedUser } from "@belajargratis/shared-types";
import { beforeEach, describe, expect, it, vi } from "vitest";

import * as repository from "./subject.repository";
import {
  createCategory,
  createSubject,
  createTopic,
  listCategories,
  listSubjects,
  listTopics,
} from "./subject.service";

vi.mock("./subject.repository", () => ({
  createCategory: vi.fn(),
  createSubject: vi.fn(),
  createTopic: vi.fn(),
  findCategoryByName: vi.fn(),
  findSubjectById: vi.fn(),
  findSubjectByName: vi.fn(),
  findTopicById: vi.fn(),
  findTopicByName: vi.fn(),
  listCategoriesForTopic: vi.fn(),
  listSubjects: vi.fn(),
  listTopicsForSubject: vi.fn(),
  recordAuditLog: vi.fn(),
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

const now = new Date("2026-01-01T00:00:00.000Z");

function buildSubject(
  overrides: Partial<Awaited<ReturnType<typeof repository.findSubjectById>>> = {},
) {
  return {
    createdAt: now,
    description: null,
    id: "subject-1",
    name: "Matematika",
    updatedAt: now,
    ...overrides,
  } as NonNullable<Awaited<ReturnType<typeof repository.findSubjectById>>>;
}

function buildTopic(overrides: Partial<Awaited<ReturnType<typeof repository.findTopicById>>> = {}) {
  return {
    createdAt: now,
    description: null,
    id: "topic-1",
    name: "Aljabar",
    subjectId: "subject-1",
    updatedAt: now,
    ...overrides,
  } as NonNullable<Awaited<ReturnType<typeof repository.findTopicById>>>;
}

function buildCategory(
  overrides: Partial<Awaited<ReturnType<typeof repository.findCategoryById>>> = {},
) {
  return {
    createdAt: now,
    description: null,
    id: "category-1",
    name: "Persamaan Linear",
    topicId: "topic-1",
    updatedAt: now,
    ...overrides,
  } as NonNullable<Awaited<ReturnType<typeof repository.findCategoryById>>>;
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe("createSubject", () => {
  it("creates a subject and audits when the name is unique", async () => {
    mocked.findSubjectByName.mockResolvedValue(null);
    mocked.createSubject.mockResolvedValue(buildSubject({ name: "Fisika" }));

    const result = await createSubject({ name: "Fisika" }, teacher, context);

    expect(result.name).toBe("Fisika");
    expect(mocked.createSubject).toHaveBeenCalledWith(expect.objectContaining({ name: "Fisika" }));
    expect(mocked.recordAuditLog).toHaveBeenCalledWith(
      expect.objectContaining({ action: "subject.create", actorId: "teacher-1" }),
    );
  });

  it("rejects a duplicate subject name with CONFLICT", async () => {
    mocked.findSubjectByName.mockResolvedValue(buildSubject());

    await expect(createSubject({ name: "Matematika" }, teacher, context)).rejects.toMatchObject({
      code: "CONFLICT",
      statusCode: 409,
    });
    expect(mocked.createSubject).not.toHaveBeenCalled();
  });
});

describe("createTopic", () => {
  it("creates a topic under an existing subject", async () => {
    mocked.findSubjectById.mockResolvedValue(buildSubject());
    mocked.findTopicByName.mockResolvedValue(null);
    mocked.createTopic.mockResolvedValue(buildTopic({ name: "Geometri" }));

    const result = await createTopic(
      { name: "Geometri", subjectId: "subject-1" },
      teacher,
      context,
    );

    expect(result.name).toBe("Geometri");
    expect(result.subjectId).toBe("subject-1");
    expect(mocked.recordAuditLog).toHaveBeenCalledWith(
      expect.objectContaining({ action: "topic.create" }),
    );
  });

  it("rejects when the parent subject does not exist", async () => {
    mocked.findSubjectById.mockResolvedValue(null);

    await expect(
      createTopic({ name: "Geometri", subjectId: "missing" }, teacher, context),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
    expect(mocked.createTopic).not.toHaveBeenCalled();
  });

  it("rejects a duplicate topic name within the subject with CONFLICT", async () => {
    mocked.findSubjectById.mockResolvedValue(buildSubject());
    mocked.findTopicByName.mockResolvedValue(buildTopic());

    await expect(
      createTopic({ name: "Aljabar", subjectId: "subject-1" }, teacher, context),
    ).rejects.toMatchObject({ code: "CONFLICT" });
    expect(mocked.createTopic).not.toHaveBeenCalled();
  });
});

describe("createCategory", () => {
  it("creates a category under an existing topic", async () => {
    mocked.findTopicById.mockResolvedValue(buildTopic());
    mocked.findCategoryByName.mockResolvedValue(null);
    mocked.createCategory.mockResolvedValue(buildCategory({ name: "Kuadrat" }));

    const result = await createCategory({ name: "Kuadrat", topicId: "topic-1" }, teacher, context);

    expect(result.name).toBe("Kuadrat");
    expect(result.topicId).toBe("topic-1");
    expect(mocked.recordAuditLog).toHaveBeenCalledWith(
      expect.objectContaining({ action: "category.create" }),
    );
  });

  it("rejects a duplicate category name within the topic with CONFLICT", async () => {
    mocked.findTopicById.mockResolvedValue(buildTopic());
    mocked.findCategoryByName.mockResolvedValue(buildCategory());

    await expect(
      createCategory({ name: "Persamaan Linear", topicId: "topic-1" }, teacher, context),
    ).rejects.toMatchObject({ code: "CONFLICT" });
    expect(mocked.createCategory).not.toHaveBeenCalled();
  });
});

describe("listing", () => {
  it("lists subjects", async () => {
    mocked.listSubjects.mockResolvedValue([buildSubject(), buildSubject({ id: "subject-2" })]);

    const result = await listSubjects();

    expect(result).toHaveLength(2);
    expect(result[0]?.id).toBe("subject-1");
  });

  it("lists topics for an existing subject", async () => {
    mocked.findSubjectById.mockResolvedValue(buildSubject());
    mocked.listTopicsForSubject.mockResolvedValue([buildTopic()]);

    const result = await listTopics("subject-1");

    expect(result).toHaveLength(1);
    expect(mocked.listTopicsForSubject).toHaveBeenCalledWith("subject-1");
  });

  it("lists categories for an existing topic", async () => {
    mocked.findTopicById.mockResolvedValue(buildTopic());
    mocked.listCategoriesForTopic.mockResolvedValue([buildCategory()]);

    const result = await listCategories("topic-1");

    expect(result).toHaveLength(1);
    expect(mocked.listCategoriesForTopic).toHaveBeenCalledWith("topic-1");
  });
});
