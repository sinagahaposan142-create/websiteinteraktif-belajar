import type { AuthenticatedUser } from "@belajargratis/shared-types";
import { beforeEach, describe, expect, it, vi } from "vitest";

import * as repository from "./quiz.repository";
import {
  addQuizQuestion,
  createBankQuestion,
  getAttemptResult,
  listBankQuestions,
  publishQuiz,
  reorderQuizQuestions,
  startAttempt,
  submitAttempt,
  updateQuiz,
} from "./quiz.service";

vi.mock("./quiz.repository", () => ({
  countAttempts: vi.fn(),
  countQuizQuestions: vi.fn(),
  createAttempt: vi.fn(),
  createBankQuestion: vi.fn(),
  createQuiz: vi.fn(),
  createQuizQuestion: vi.fn(),
  deleteBankQuestion: vi.fn(),
  deleteQuizQuestion: vi.fn(),
  finalizeAttempt: vi.fn(),
  findAttemptById: vi.fn(),
  findBankQuestionById: vi.fn(),
  findClassById: vi.fn(),
  findMembership: vi.fn(),
  findQuizById: vi.fn(),
  findQuizQuestionById: vi.fn(),
  listAnswersForAttempt: vi.fn(),
  listBankQuestions: vi.fn(),
  listPublishedQuizzesForClass: vi.fn(),
  listQuizQuestions: vi.fn(),
  listQuizzesForTeacher: vi.fn(),
  markAttemptExpired: vi.fn(),
  recordAuditLog: vi.fn(),
  reorderQuizQuestions: vi.fn(),
  setQuizStatus: vi.fn(),
  updateBankQuestion: vi.fn(),
  updateQuiz: vi.fn(),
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

// A valid MULTIPLE_CHOICE authoring definition the engine accepts. The correct
// option is "b"; an explanation is included to test reveal settings.
const mcDefinition = {
  correctOptionId: "b",
  explanation: "B is correct because ...",
  optionIds: ["a", "b", "c"],
  points: 5,
};

// A valid IMAGE_CHOICE authoring definition. Options carry {id, imageUrl}; the
// correct option is "img-b". Used to prove the served DTO renders image options
// while withholding the scoring key.
const imageDefinition = {
  correctOptionId: "img-b",
  options: [
    { id: "img-a", imageUrl: "https://cdn.example.id/a.png" },
    { id: "img-b", imageUrl: "https://cdn.example.id/b.png" },
  ],
  points: 4,
};

// A valid MULTIPLE_SELECT authoring definition with four options, all four of
// which are correct. Selecting exactly two correct ids (and none wrong) yields a
// partial-credit fraction of (2 - 0) / 4 = 0.5 — a genuinely fractional award
// used to prove partial credit survives against the QuizQuestion.points column.
const multiSelectDefinition = {
  correctOptionIds: ["a", "b", "c", "d"],
  optionIds: ["a", "b", "c", "d"],
  points: 1,
};

// A valid POLL authoring definition. POLL is ungraded (handler.graded === false)
// so it must never contribute to maxScore, whether answered or skipped.
const pollDefinition = {
  optionIds: ["yes", "no"],
};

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

function buildQuiz(overrides: Partial<repository.QuizRecord> = {}): repository.QuizRecord {
  return {
    availableFrom: null,
    availableUntil: null,
    classId: null,
    createdAt: now,
    description: null,
    id: "quiz-1",
    maxAttempts: null,
    passingScore: null,
    questionPoolSize: null,
    randomizeAnswers: false,
    randomizeQuestions: false,
    showCorrectAnswer: false,
    showExplanation: false,
    status: "PUBLISHED",
    teacherId: "teacher-1",
    timeLimitSeconds: null,
    title: "Kuis Aljabar",
    updatedAt: now,
    ...overrides,
  };
}

function buildBankQuestion(
  overrides: Partial<repository.BankQuestionRecord> = {},
): repository.BankQuestionRecord {
  return {
    archived: false,
    createdAt: now,
    definition: mcDefinition,
    difficulty: "EASY",
    id: "bank-1",
    points: 5,
    prompt: "2 + 2 = ?",
    subjectId: null,
    tags: ["math"],
    teacherId: "teacher-1",
    topicId: null,
    type: "MULTIPLE_CHOICE",
    updatedAt: now,
    ...overrides,
  };
}

function buildQuizQuestion(
  overrides: Partial<repository.QuizQuestionRecord> = {},
): repository.QuizQuestionRecord {
  return {
    createdAt: now,
    definition: mcDefinition,
    id: "qq-1",
    points: 5,
    position: 0,
    prompt: "2 + 2 = ?",
    quizId: "quiz-1",
    sourceBankQuestionId: null,
    type: "MULTIPLE_CHOICE",
    updatedAt: now,
    ...overrides,
  };
}

function buildAttempt(
  overrides: Partial<repository.QuizAttemptRecord> = {},
): repository.QuizAttemptRecord {
  return {
    attemptNumber: 1,
    expiresAt: null,
    id: "attempt-1",
    maxScore: null,
    passed: null,
    questionOrder: ["qq-1"],
    quizId: "quiz-1",
    score: null,
    startedAt: now,
    status: "IN_PROGRESS",
    studentId: "student-1",
    submittedAt: null,
    ...overrides,
  };
}

beforeEach(() => {
  vi.resetAllMocks();
});

describe("updateQuiz", () => {
  it("rejects a teacher who does not own the quiz with FORBIDDEN", async () => {
    mocked.findQuizById.mockResolvedValue(buildQuiz({ teacherId: "teacher-1" }));

    await expect(
      updateQuiz("quiz-1", { title: "Baru" }, otherTeacher, context),
    ).rejects.toMatchObject({ code: "FORBIDDEN", statusCode: 403 });
    expect(mocked.updateQuiz).not.toHaveBeenCalled();
  });

  it("updates settings and audits for the owning teacher", async () => {
    mocked.findQuizById.mockResolvedValue(buildQuiz({ status: "DRAFT" }));
    mocked.updateQuiz.mockResolvedValue(buildQuiz({ status: "DRAFT", title: "Kuis Baru" }));

    const result = await updateQuiz("quiz-1", { title: "Kuis Baru" }, teacher, context);

    expect(result.title).toBe("Kuis Baru");
    expect(mocked.recordAuditLog).toHaveBeenCalledWith(
      expect.objectContaining({ action: "quiz.update" }),
    );
  });

  it("rejects re-parenting the quiz onto a class the actor does not own", async () => {
    // The actor owns the quiz but the target class belongs to another teacher.
    mocked.findQuizById.mockResolvedValue(buildQuiz({ status: "DRAFT" }));
    mocked.findClassById.mockResolvedValue(buildClass({ id: "class-9", teacherId: "teacher-2" }));

    await expect(
      updateQuiz("quiz-1", { classId: "class-9" }, teacher, context),
    ).rejects.toMatchObject({ code: "FORBIDDEN", statusCode: 403 });
    expect(mocked.updateQuiz).not.toHaveBeenCalled();
  });

  it("rejects re-parenting onto a class that does not exist", async () => {
    mocked.findQuizById.mockResolvedValue(buildQuiz({ status: "DRAFT" }));
    mocked.findClassById.mockResolvedValue(null);

    await expect(
      updateQuiz("quiz-1", { classId: "class-missing" }, teacher, context),
    ).rejects.toMatchObject({ code: "NOT_FOUND", statusCode: 404 });
    expect(mocked.updateQuiz).not.toHaveBeenCalled();
  });

  it("allows re-parenting onto a class the actor owns", async () => {
    mocked.findQuizById.mockResolvedValue(buildQuiz({ status: "DRAFT" }));
    mocked.findClassById.mockResolvedValue(buildClass({ id: "class-2", teacherId: "teacher-1" }));
    mocked.updateQuiz.mockResolvedValue(buildQuiz({ classId: "class-2", status: "DRAFT" }));

    const result = await updateQuiz("quiz-1", { classId: "class-2" }, teacher, context);

    expect(result.classId).toBe("class-2");
    expect(mocked.updateQuiz).toHaveBeenCalledWith(
      "quiz-1",
      expect.objectContaining({ classId: "class-2" }),
    );
  });
});

describe("publishQuiz", () => {
  it("transitions DRAFT to PUBLISHED for the owning teacher", async () => {
    mocked.findQuizById.mockResolvedValue(buildQuiz({ status: "DRAFT" }));
    mocked.countQuizQuestions.mockResolvedValue(2);
    mocked.setQuizStatus.mockResolvedValue(buildQuiz({ status: "PUBLISHED" }));

    const result = await publishQuiz("quiz-1", teacher, context);

    expect(mocked.setQuizStatus).toHaveBeenCalledWith("quiz-1", "PUBLISHED");
    expect(result.status).toBe("PUBLISHED");
    expect(mocked.recordAuditLog).toHaveBeenCalledWith(
      expect.objectContaining({ action: "quiz.publish" }),
    );
  });

  it("refuses to publish a quiz with no questions", async () => {
    mocked.findQuizById.mockResolvedValue(buildQuiz({ status: "DRAFT" }));
    mocked.countQuizQuestions.mockResolvedValue(0);

    await expect(publishQuiz("quiz-1", teacher, context)).rejects.toMatchObject({
      code: "BAD_REQUEST",
    });
    expect(mocked.setQuizStatus).not.toHaveBeenCalled();
  });
});

describe("createBankQuestion", () => {
  it("validates authoring via the engine and rejects a malformed definition", async () => {
    // correctOptionId "z" is not one of the options -> engine INVALID_AUTHORING.
    await expect(
      createBankQuestion(
        {
          definition: { correctOptionId: "z", optionIds: ["a", "b"], points: 1 },
          points: 1,
          prompt: "bad",
          tags: [],
          type: "MULTIPLE_CHOICE",
        },
        teacher,
        context,
      ),
    ).rejects.toMatchObject({ code: "VALIDATION_ERROR", statusCode: 422 });
    expect(mocked.createBankQuestion).not.toHaveBeenCalled();
  });

  it("creates a valid bank question owned by the actor and audits", async () => {
    mocked.createBankQuestion.mockResolvedValue(buildBankQuestion());

    const result = await createBankQuestion(
      {
        definition: mcDefinition,
        points: 5,
        prompt: "2 + 2 = ?",
        tags: ["math"],
        type: "MULTIPLE_CHOICE",
      },
      teacher,
      context,
    );

    expect(mocked.createBankQuestion).toHaveBeenCalledWith(
      expect.objectContaining({ teacherId: "teacher-1", type: "MULTIPLE_CHOICE" }),
    );
    expect(result.teacherId).toBe("teacher-1");
    expect(mocked.recordAuditLog).toHaveBeenCalledWith(
      expect.objectContaining({ action: "bank-question.create" }),
    );
  });
});

describe("listBankQuestions", () => {
  it("scopes the query to the actor's own bank", async () => {
    mocked.listBankQuestions.mockResolvedValue([buildBankQuestion()]);

    await listBankQuestions({ includeArchived: false, tag: "math" }, teacher);

    expect(mocked.listBankQuestions).toHaveBeenCalledWith(
      "teacher-1",
      expect.objectContaining({ tag: "math" }),
    );
  });
});

describe("addQuizQuestion (pull from bank)", () => {
  it("copies the bank question's snapshot into a quiz-local question", async () => {
    mocked.findQuizById.mockResolvedValue(buildQuiz({ status: "DRAFT" }));
    mocked.countQuizQuestions.mockResolvedValue(0);
    mocked.findBankQuestionById.mockResolvedValue(buildBankQuestion());
    mocked.createQuizQuestion.mockImplementation(async (input) =>
      buildQuizQuestion({
        points: input.points,
        prompt: input.prompt,
        sourceBankQuestionId: input.sourceBankQuestionId,
        type: input.type,
      }),
    );

    const result = await addQuizQuestion(
      "quiz-1",
      { sourceBankQuestionId: "bank-1" },
      teacher,
      context,
    );

    expect(mocked.createQuizQuestion).toHaveBeenCalledWith(
      expect.objectContaining({
        points: 5,
        prompt: "2 + 2 = ?",
        quizId: "quiz-1",
        sourceBankQuestionId: "bank-1",
        type: "MULTIPLE_CHOICE",
      }),
    );
    expect(result.sourceBankQuestionId).toBe("bank-1");
  });

  it("rejects pulling another teacher's bank question", async () => {
    // Quiz is owned by the actor, but the referenced bank question is not.
    mocked.findQuizById.mockResolvedValue(buildQuiz({ status: "DRAFT" }));
    mocked.countQuizQuestions.mockResolvedValue(0);
    mocked.findBankQuestionById.mockResolvedValue(buildBankQuestion({ teacherId: "teacher-2" }));

    await expect(
      addQuizQuestion("quiz-1", { sourceBankQuestionId: "bank-1" }, teacher, context),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(mocked.createQuizQuestion).not.toHaveBeenCalled();
  });
});

describe("startAttempt", () => {
  it("rejects before the availability window opens", async () => {
    mocked.findQuizById.mockResolvedValue(
      buildQuiz({ availableFrom: new Date("2999-01-01T00:00:00.000Z") }),
    );

    await expect(startAttempt("quiz-1", student, context)).rejects.toMatchObject({
      code: "FORBIDDEN",
    });
    expect(mocked.createAttempt).not.toHaveBeenCalled();
  });

  it("rejects after the availability window closes", async () => {
    mocked.findQuizById.mockResolvedValue(
      buildQuiz({ availableUntil: new Date("2000-01-01T00:00:00.000Z") }),
    );

    await expect(startAttempt("quiz-1", student, context)).rejects.toMatchObject({
      code: "FORBIDDEN",
    });
  });

  it("rejects once maxAttempts is reached", async () => {
    mocked.findQuizById.mockResolvedValue(buildQuiz({ maxAttempts: 2 }));
    mocked.countAttempts.mockResolvedValue(2);

    await expect(startAttempt("quiz-1", student, context)).rejects.toMatchObject({
      code: "FORBIDDEN",
    });
    expect(mocked.createAttempt).not.toHaveBeenCalled();
  });

  it("serves a student-safe DTO with NO correct answers or explanations", async () => {
    mocked.findQuizById.mockResolvedValue(buildQuiz({ timeLimitSeconds: 600 }));
    mocked.countAttempts.mockResolvedValue(0);
    mocked.listQuizQuestions.mockResolvedValue([buildQuizQuestion()]);
    mocked.createAttempt.mockResolvedValue(
      buildAttempt({ expiresAt: new Date(now.getTime() + 600000) }),
    );

    const result = await startAttempt("quiz-1", student, context);

    expect(result.questions).toHaveLength(1);
    const served = result.questions[0];
    // Only public option ids are exposed; the definition/correct answer never is.
    expect(served?.options).toEqual(["a", "b", "c"]);
    const serialized = JSON.stringify(result);
    expect(serialized).not.toContain("correctOptionId");
    expect(serialized).not.toContain("B is correct because");
    expect(mocked.recordAuditLog).toHaveBeenCalledWith(
      expect.objectContaining({ action: "attempt.start" }),
    );
  });

  it("serves IMAGE_CHOICE image options while withholding the correct option id", async () => {
    mocked.findQuizById.mockResolvedValue(buildQuiz());
    mocked.countAttempts.mockResolvedValue(0);
    mocked.listQuizQuestions.mockResolvedValue([
      buildQuizQuestion({ definition: imageDefinition, points: 4, type: "IMAGE_CHOICE" }),
    ]);
    mocked.createAttempt.mockResolvedValue(buildAttempt());

    const result = await startAttempt("quiz-1", student, context);

    const served = result.questions[0];
    // Students receive the renderable image options (id + imageUrl only)...
    expect(served?.imageOptions).toEqual([
      { id: "img-a", imageUrl: "https://cdn.example.id/a.png" },
      { id: "img-b", imageUrl: "https://cdn.example.id/b.png" },
    ]);
    // ...and the flat optionIds shape is null for this type.
    expect(served?.options).toBeNull();
    // ...but the correct option id and definition never leak.
    const serialized = JSON.stringify(result);
    expect(serialized).not.toContain("correctOptionId");
    expect(serialized).not.toContain('img-b","correct');
  });

  it("draws a random pool subset even when question order is not randomized", async () => {
    // questionPoolSize=1 over 3 questions, randomizeQuestions=false. Pool
    // selection must still be a random draw (not a fixed prefix), so a snapshot
    // of the chosen id is not guaranteed to be the first authored question.
    mocked.findQuizById.mockResolvedValue(
      buildQuiz({ questionPoolSize: 1, randomizeQuestions: false }),
    );
    mocked.countAttempts.mockResolvedValue(0);
    mocked.listQuizQuestions.mockResolvedValue([
      buildQuizQuestion({ id: "qq-a", position: 0 }),
      buildQuizQuestion({ id: "qq-b", position: 1 }),
      buildQuizQuestion({ id: "qq-c", position: 2 }),
    ]);
    mocked.createAttempt.mockImplementation(async (input) =>
      buildAttempt({ questionOrder: [...input.questionOrder] }),
    );

    // Force the shuffle to pick the last question so we prove the pool is NOT a
    // fixed prefix: Math.random -> 0 makes Fisher-Yates rotate the last element
    // into the front, so the drawn subset is not the authored first question.
    const randomSpy = vi.spyOn(Math, "random").mockReturnValue(0);
    try {
      const result = await startAttempt("quiz-1", student, context);
      expect(result.questions).toHaveLength(1);
      expect(result.questions[0]?.id).not.toBe("qq-a");
    } finally {
      randomSpy.mockRestore();
    }
  });
});

describe("reorderQuizQuestions", () => {
  it("reorders atomically via the repository transaction helper", async () => {
    mocked.findQuizById.mockResolvedValue(buildQuiz({ status: "DRAFT" }));
    mocked.listQuizQuestions
      .mockResolvedValueOnce([
        buildQuizQuestion({ id: "qq-a", position: 0 }),
        buildQuizQuestion({ id: "qq-b", position: 1 }),
      ])
      .mockResolvedValueOnce([
        buildQuizQuestion({ id: "qq-b", position: 0 }),
        buildQuizQuestion({ id: "qq-a", position: 1 }),
      ]);

    const result = await reorderQuizQuestions("quiz-1", { questionIds: ["qq-b", "qq-a"] }, teacher);

    // A single atomic call replaces the previous per-id Promise.all writes.
    expect(mocked.reorderQuizQuestions).toHaveBeenCalledWith(["qq-b", "qq-a"]);
    expect(result.map((question) => question.id)).toEqual(["qq-b", "qq-a"]);
  });

  it("rejects an id set that does not match the quiz's questions", async () => {
    mocked.findQuizById.mockResolvedValue(buildQuiz({ status: "DRAFT" }));
    mocked.listQuizQuestions.mockResolvedValue([buildQuizQuestion({ id: "qq-a" })]);

    await expect(
      reorderQuizQuestions("quiz-1", { questionIds: ["qq-x"] }, teacher),
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
    expect(mocked.reorderQuizQuestions).not.toHaveBeenCalled();
  });
});

describe("submitAttempt", () => {
  it("scores server-side via the engine, ignoring any client-sent score", async () => {
    mocked.findAttemptById.mockResolvedValue(buildAttempt());
    mocked.findQuizById.mockResolvedValue(buildQuiz({ passingScore: 50 }));
    mocked.listQuizQuestions.mockResolvedValue([buildQuizQuestion()]);
    mocked.finalizeAttempt.mockImplementation(async (input) =>
      buildAttempt({
        maxScore: input.maxScore,
        passed: input.passed,
        score: input.score,
        status: "SUBMITTED",
        submittedAt: now,
      }),
    );

    // The client tries to smuggle a bogus score alongside the raw answer; the
    // service only reads the raw answer and computes points from the definition.
    const result = await submitAttempt(
      "attempt-1",
      { answers: { "qq-1": { score: 9999, selectedOptionId: "b" } } },
      student,
      context,
    );

    expect(mocked.finalizeAttempt).toHaveBeenCalledWith(
      expect.objectContaining({ maxScore: 5, passed: true, score: 5 }),
    );
    expect(result.score).toBe(5);
    expect(result.maxScore).toBe(5);
    expect(result.passed).toBe(true);
  });

  it("uses the QuizQuestion.points column as the authority when it differs from the definition", async () => {
    // The column says the question is worth 10 points, but the embedded
    // definition.points says 5. maxScore MUST follow the column (10), and a
    // fully-correct answer must award the full column value (10) so answered,
    // unanswered, and served points all agree.
    mocked.findAttemptById.mockResolvedValue(buildAttempt());
    mocked.findQuizById.mockResolvedValue(buildQuiz({ passingScore: 50 }));
    mocked.listQuizQuestions.mockResolvedValue([
      buildQuizQuestion({ definition: { ...mcDefinition, points: 5 }, points: 10 }),
    ]);
    mocked.finalizeAttempt.mockImplementation(async (input) =>
      buildAttempt({
        maxScore: input.maxScore,
        passed: input.passed,
        score: input.score,
        status: "SUBMITTED",
      }),
    );

    const result = await submitAttempt(
      "attempt-1",
      { answers: { "qq-1": { selectedOptionId: "b" } } },
      student,
      context,
    );

    expect(mocked.finalizeAttempt).toHaveBeenCalledWith(
      expect.objectContaining({ maxScore: 10, passed: true, score: 10 }),
    );
    expect(result.score).toBe(10);
    expect(result.maxScore).toBe(10);
  });

  it("keeps maxScore on the column even when a served question is left unanswered", async () => {
    // Two questions, both with column points that differ from the definition;
    // one answered correctly, one unanswered. maxScore = sum of column points.
    mocked.findAttemptById.mockResolvedValue(buildAttempt({ questionOrder: ["qq-1", "qq-2"] }));
    mocked.findQuizById.mockResolvedValue(buildQuiz({ passingScore: 50 }));
    mocked.listQuizQuestions.mockResolvedValue([
      buildQuizQuestion({ definition: { ...mcDefinition, points: 5 }, id: "qq-1", points: 10 }),
      buildQuizQuestion({ definition: { ...mcDefinition, points: 5 }, id: "qq-2", points: 10 }),
    ]);
    mocked.finalizeAttempt.mockImplementation(async (input) =>
      buildAttempt({ maxScore: input.maxScore, passed: input.passed, score: input.score }),
    );

    const result = await submitAttempt(
      "attempt-1",
      { answers: { "qq-1": { selectedOptionId: "b" } } },
      student,
      context,
    );

    // Answered (10) + unanswered (0), maxScore 10 + 10 = 20.
    expect(result.score).toBe(10);
    expect(result.maxScore).toBe(20);
  });

  it("marks the attempt failed when below the passing score", async () => {
    mocked.findAttemptById.mockResolvedValue(buildAttempt());
    mocked.findQuizById.mockResolvedValue(buildQuiz({ passingScore: 50 }));
    mocked.listQuizQuestions.mockResolvedValue([buildQuizQuestion()]);
    mocked.finalizeAttempt.mockImplementation(async (input) =>
      buildAttempt({ maxScore: input.maxScore, passed: input.passed, score: input.score }),
    );

    const result = await submitAttempt(
      "attempt-1",
      { answers: { "qq-1": { selectedOptionId: "a" } } },
      student,
      context,
    );

    expect(result.score).toBe(0);
    expect(result.passed).toBe(false);
  });

  it("preserves partial credit on a >1 column: a half-correct MULTIPLE_SELECT scores half the column", async () => {
    // Column points = 10, definition.points = 1. The student selects two of the
    // four correct options (no wrong picks), so the engine fraction is 0.5. The
    // award MUST be 10 * 0.5 = 5 (real partial credit), NOT rounded to 0 or 10,
    // and maxScore MUST follow the column (10).
    mocked.findAttemptById.mockResolvedValue(buildAttempt());
    mocked.findQuizById.mockResolvedValue(buildQuiz({ passingScore: 50 }));
    mocked.listQuizQuestions.mockResolvedValue([
      buildQuizQuestion({ definition: multiSelectDefinition, points: 10, type: "MULTIPLE_SELECT" }),
    ]);
    mocked.finalizeAttempt.mockImplementation(async (input) =>
      buildAttempt({ maxScore: input.maxScore, passed: input.passed, score: input.score }),
    );

    const result = await submitAttempt(
      "attempt-1",
      { answers: { "qq-1": { selectedOptionIds: ["a", "b"] } } },
      student,
      context,
    );

    expect(mocked.finalizeAttempt).toHaveBeenCalledWith(
      expect.objectContaining({ maxScore: 10, score: 5 }),
    );
    expect(result.score).toBe(5);
    expect(result.maxScore).toBe(10);
    expect(result.scorePercent).toBe(50);
  });

  it("does not hand full marks for a half-correct answer on the default 1-point column", async () => {
    // Two MULTIPLE_SELECT questions on the DEFAULT 1-point column, each answered
    // half-correct (fraction 0.5). Without keeping fractional awards through the
    // aggregation this would round each to a full point (Math.round(0.5) === 1)
    // and award full marks. Keeping the unrounded running total gives
    // 0.5 + 0.5 = 1.0 out of a maxScore of 2 — 50%, NOT full marks.
    mocked.findAttemptById.mockResolvedValue(buildAttempt({ questionOrder: ["qq-1", "qq-2"] }));
    mocked.findQuizById.mockResolvedValue(buildQuiz({ passingScore: 100 }));
    mocked.listQuizQuestions.mockResolvedValue([
      buildQuizQuestion({
        definition: multiSelectDefinition,
        id: "qq-1",
        points: 1,
        type: "MULTIPLE_SELECT",
      }),
      buildQuizQuestion({
        definition: multiSelectDefinition,
        id: "qq-2",
        points: 1,
        type: "MULTIPLE_SELECT",
      }),
    ]);
    mocked.finalizeAttempt.mockImplementation(async (input) =>
      buildAttempt({ maxScore: input.maxScore, passed: input.passed, score: input.score }),
    );

    const result = await submitAttempt(
      "attempt-1",
      {
        answers: {
          "qq-1": { selectedOptionIds: ["a", "b"] },
          "qq-2": { selectedOptionIds: ["a", "b"] },
        },
      },
      student,
      context,
    );

    // maxScore = two 1-point columns = 2; true award = 0.5 + 0.5 = 1 (50%).
    expect(result.maxScore).toBe(2);
    expect(result.scorePercent).toBe(50);
    // A half-correct pair is NOT full marks, so it fails a 100% passing score.
    expect(result.passed).toBe(false);
  });

  it("excludes a skipped ungraded POLL from maxScore (same denominator as when answered)", async () => {
    // One graded MULTIPLE_CHOICE (column 5) answered correctly plus one ungraded
    // POLL that the student SKIPS. The POLL must contribute 0 to maxScore just as
    // it would if answered, so the passing-score denominator stays at 5.
    mocked.findAttemptById.mockResolvedValue(buildAttempt({ questionOrder: ["qq-1", "qq-poll"] }));
    mocked.findQuizById.mockResolvedValue(buildQuiz({ passingScore: 50 }));
    mocked.listQuizQuestions.mockResolvedValue([
      buildQuizQuestion({ id: "qq-1", points: 5, type: "MULTIPLE_CHOICE" }),
      buildQuizQuestion({ definition: pollDefinition, id: "qq-poll", points: 3, type: "POLL" }),
    ]);
    mocked.finalizeAttempt.mockImplementation(async (input) =>
      buildAttempt({ maxScore: input.maxScore, passed: input.passed, score: input.score }),
    );

    const result = await submitAttempt(
      "attempt-1",
      { answers: { "qq-1": { selectedOptionId: "b" } } },
      student,
      context,
    );

    // maxScore excludes the skipped ungraded POLL (5, not 5 + 3).
    expect(result.score).toBe(5);
    expect(result.maxScore).toBe(5);
    expect(result.scorePercent).toBe(100);
    // The persisted POLL answer is recorded as unscored (mirrors the answered path).
    const finalizeArg = mocked.finalizeAttempt.mock.calls[0]?.[0];
    const pollAnswer = finalizeArg?.answers.find((answer) => answer.quizQuestionId === "qq-poll");
    expect(pollAnswer).toMatchObject({ pointsPossible: null, scored: false });
  });

  it("rejects a second submit of an already-submitted attempt with CONFLICT", async () => {
    mocked.findAttemptById.mockResolvedValue(buildAttempt({ status: "SUBMITTED" }));

    await expect(
      submitAttempt("attempt-1", { answers: {} }, student, context),
    ).rejects.toMatchObject({ code: "CONFLICT" });
    expect(mocked.finalizeAttempt).not.toHaveBeenCalled();
  });

  it("rejects and expires an attempt past its time limit", async () => {
    mocked.findAttemptById.mockResolvedValue(
      buildAttempt({ expiresAt: new Date("2000-01-01T00:00:00.000Z") }),
    );
    mocked.markAttemptExpired.mockResolvedValue(buildAttempt({ status: "EXPIRED" }));

    await expect(
      submitAttempt("attempt-1", { answers: {} }, student, context),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(mocked.markAttemptExpired).toHaveBeenCalledWith("attempt-1");
    expect(mocked.finalizeAttempt).not.toHaveBeenCalled();
  });

  it("rejects submitting an attempt that belongs to another student", async () => {
    mocked.findAttemptById.mockResolvedValue(buildAttempt({ studentId: "student-9" }));

    await expect(
      submitAttempt("attempt-1", { answers: {} }, student, context),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
  });
});

describe("getAttemptResult", () => {
  it("hides correct answers and explanations when the settings disable them", async () => {
    mocked.findAttemptById.mockResolvedValue(
      buildAttempt({ maxScore: 5, passed: true, score: 5, status: "SUBMITTED", submittedAt: now }),
    );
    mocked.findQuizById.mockResolvedValue(
      buildQuiz({ showCorrectAnswer: false, showExplanation: false }),
    );
    mocked.listQuizQuestions.mockResolvedValue([buildQuizQuestion()]);
    mocked.listAnswersForAttempt.mockResolvedValue([
      {
        attemptId: "attempt-1",
        id: "ans-1",
        isCorrect: true,
        pointsAwarded: 5,
        pointsPossible: 5,
        quizQuestionId: "qq-1",
        response: { selectedOptionId: "b" },
        scored: true,
      },
    ]);

    const result = await getAttemptResult("attempt-1", student);

    const question = result.questions[0];
    expect(question?.correctAnswer).toBeNull();
    expect(question?.explanation).toBeNull();
    // The score/correctness are still returned.
    expect(question?.isCorrect).toBe(true);
    expect(result.score).toBe(5);
  });

  it("reveals correct answers and explanations when the settings enable them", async () => {
    mocked.findAttemptById.mockResolvedValue(
      buildAttempt({ maxScore: 5, passed: true, score: 5, status: "SUBMITTED", submittedAt: now }),
    );
    mocked.findQuizById.mockResolvedValue(
      buildQuiz({ showCorrectAnswer: true, showExplanation: true }),
    );
    mocked.listQuizQuestions.mockResolvedValue([buildQuizQuestion()]);
    mocked.listAnswersForAttempt.mockResolvedValue([
      {
        attemptId: "attempt-1",
        id: "ans-1",
        isCorrect: true,
        pointsAwarded: 5,
        pointsPossible: 5,
        quizQuestionId: "qq-1",
        response: { selectedOptionId: "b" },
        scored: true,
      },
    ]);

    const result = await getAttemptResult("attempt-1", student);

    const question = result.questions[0];
    expect(question?.correctAnswer).toEqual(mcDefinition);
    expect(question?.explanation).toBe("B is correct because ...");
  });

  it("rejects a student who does not own the attempt", async () => {
    mocked.findAttemptById.mockResolvedValue(buildAttempt({ studentId: "student-9" }));
    mocked.findQuizById.mockResolvedValue(buildQuiz());

    await expect(getAttemptResult("attempt-1", student)).rejects.toMatchObject({
      code: "FORBIDDEN",
    });
  });

  it("flags an EXPIRED attempt distinctly from a zero-answer submission", async () => {
    mocked.findAttemptById.mockResolvedValue(buildAttempt({ status: "EXPIRED" }));
    mocked.findQuizById.mockResolvedValue(buildQuiz());
    mocked.listQuizQuestions.mockResolvedValue([buildQuizQuestion()]);
    mocked.listAnswersForAttempt.mockResolvedValue([]);

    const result = await getAttemptResult("attempt-1", student);

    expect(result.expired).toBe(true);
    expect(result.status).toBe("EXPIRED");
    expect(result.questions).toHaveLength(0);
    expect(result.score).toBeNull();
  });
});
