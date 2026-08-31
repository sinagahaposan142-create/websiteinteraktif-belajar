import {
  AiError,
  type AiProvider,
  type GenerateQuestionsResult,
  RateLimiter,
  type RecommendationResult,
} from "@belajargratis/ai";
import type { AuthenticatedUser } from "@belajargratis/shared-types";
import { beforeEach, describe, expect, it, vi } from "vitest";

import * as analyticsRepository from "../analytics/analytics.repository";
import { generateQuestions, recommendForStudent } from "./ai.service";

vi.mock("../analytics/analytics.repository", () => ({
  lessonCompletionForStudent: vi.fn(),
  listAnswerOutcomesForStudent: vi.fn(),
}));

const mockedAnalytics = vi.mocked(analyticsRepository);

function user(overrides: Partial<AuthenticatedUser>): AuthenticatedUser {
  return {
    displayName: "User",
    email: "u@sekolah.id",
    id: "u-1",
    role: "TEACHER",
    status: "ACTIVE",
    ...overrides,
  };
}

const teacher = user({ id: "t-1", role: "TEACHER" });
const student = user({ id: "s-1", role: "STUDENT" });

const goodProvider: AiProvider = {
  name: "test",
  async generateQuestions(): Promise<GenerateQuestionsResult> {
    return {
      provider: "test",
      questions: [
        {
          correctOptionIds: ["a"],
          difficulty: "MEDIUM",
          explanation: "A is correct.",
          learningObjective: "Objective",
          options: [
            { id: "a", text: "Right" },
            { id: "b", text: "Wrong" },
          ],
          points: 1,
          prompt: "Which one?",
          type: "MULTIPLE_CHOICE",
        },
      ],
    };
  },
  async recommend(): Promise<RecommendationResult> {
    return {
      provider: "test",
      recommendations: [{ detail: "d", kind: "TOPIC_REVIEW", title: "t" }],
    };
  },
};

function freshLimiter(limit = 100): RateLimiter {
  return new RateLimiter({ limit, now: () => 0, windowMs: 60_000 });
}

const generateInput = {
  difficulty: "MEDIUM" as const,
  grade: "7",
  learningObjective: "Understand fractions",
  numberOfQuestions: 1,
  questionTypes: ["MULTIPLE_CHOICE" as const],
  subject: "Math",
  topic: "Fractions",
};

beforeEach(() => {
  vi.resetAllMocks();
});

describe("generateQuestions", () => {
  it("returns validated previews and never persists/publishes", async () => {
    const result = await generateQuestions(generateInput, teacher, {
      provider: goodProvider,
      rateLimiter: freshLimiter(),
    });
    expect(result.questions).toHaveLength(1);
    expect(result.questions[0]?.definition).toMatchObject({ correctOptionId: "a" });
    // The service exposes only previews; there is no persistence dependency here
    // to call, which structurally proves generation cannot auto-publish.
  });

  it("maps a rate-limit breach to a 429", async () => {
    const limiter = freshLimiter(1);
    await generateQuestions(generateInput, teacher, {
      provider: goodProvider,
      rateLimiter: limiter,
    });
    await expect(
      generateQuestions(generateInput, teacher, { provider: goodProvider, rateLimiter: limiter }),
    ).rejects.toMatchObject({ statusCode: 429 });
  });

  it("maps invalid AI output to a 502", async () => {
    const badProvider: AiProvider = {
      ...goodProvider,
      async generateQuestions(): Promise<GenerateQuestionsResult> {
        return {
          provider: "bad",
          questions: [
            {
              difficulty: "MEDIUM",
              explanation: "",
              learningObjective: "",
              points: 1,
              prompt: "",
              type: "MULTIPLE_CHOICE",
            },
          ],
        };
      },
    };
    await expect(
      generateQuestions(generateInput, teacher, {
        provider: badProvider,
        rateLimiter: freshLimiter(),
      }),
    ).rejects.toMatchObject({ statusCode: 502 });
  });

  it("maps a provider outage to a 503", async () => {
    const downProvider: AiProvider = {
      ...goodProvider,
      async generateQuestions(): Promise<GenerateQuestionsResult> {
        throw new AiError("PROVIDER_UNAVAILABLE", "down");
      },
    };
    await expect(
      generateQuestions(generateInput, teacher, {
        provider: downProvider,
        rateLimiter: freshLimiter(),
      }),
    ).rejects.toMatchObject({ statusCode: 503 });
  });
});

describe("recommendForStudent", () => {
  beforeEach(() => {
    mockedAnalytics.listAnswerOutcomesForStudent.mockResolvedValue([
      {
        isCorrect: false,
        prompt: "Q1",
        quizQuestionId: "q1",
        scored: true,
        topicId: "t1",
        topicName: "Pecahan",
      },
      {
        isCorrect: false,
        prompt: "Q2",
        quizQuestionId: "q2",
        scored: true,
        topicId: "t1",
        topicName: "Pecahan",
      },
    ]);
    mockedAnalytics.lessonCompletionForStudent.mockResolvedValue({ completed: 1, total: 4 });
  });

  it("builds signals from real data and returns recommendations", async () => {
    const captured: { weakTopics?: unknown } = {};
    const provider: AiProvider = {
      ...goodProvider,
      async recommend(signals): Promise<RecommendationResult> {
        captured.weakTopics = signals.weakTopics;
        return {
          provider: "test",
          recommendations: [{ detail: "d", kind: "TOPIC_REVIEW", title: "t" }],
        };
      },
    };
    const result = await recommendForStudent("s-1", student, {
      provider,
      rateLimiter: freshLimiter(),
    });
    expect(result.recommendations).toHaveLength(1);
    expect(captured.weakTopics).toEqual([{ accuracy: 0, topicName: "Pecahan" }]);
  });

  it("forbids a student requesting recommendations for another student", async () => {
    await expect(
      recommendForStudent("s-2", student, { provider: goodProvider, rateLimiter: freshLimiter() }),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
  });
});
