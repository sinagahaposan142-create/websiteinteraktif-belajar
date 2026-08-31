import { describe, expect, it } from "vitest";

import { MockAiProvider } from "./mock-provider";
import type { GenerateQuestionsRequest, RecommendationSignals } from "./types";
import { validateGeneratedQuestions } from "./validate-output";

const provider = new MockAiProvider();

const request: GenerateQuestionsRequest = {
  difficulty: "MEDIUM",
  grade: "7",
  learningObjective: "Understand fractions",
  numberOfQuestions: 4,
  questionTypes: ["MULTIPLE_CHOICE", "TRUE_FALSE", "NUMERIC"],
  subject: "Matematika",
  topic: "Pecahan",
};

describe("MockAiProvider.generateQuestions", () => {
  it("implements the AiProvider interface and reports its name", () => {
    expect(provider.name).toBe("mock");
  });

  it("produces the requested count, cycling requested types", async () => {
    const result = await provider.generateQuestions(request);
    expect(result.questions).toHaveLength(4);
    expect(result.provider).toBe("mock");
    expect(result.questions.map((q) => q.type)).toEqual([
      "MULTIPLE_CHOICE",
      "TRUE_FALSE",
      "NUMERIC",
      "MULTIPLE_CHOICE",
    ]);
  });

  it("produces output that passes validation (offline generate->validate works)", async () => {
    const result = await provider.generateQuestions(request);
    expect(() => validateGeneratedQuestions(result.questions)).not.toThrow();
  });

  it("is deterministic for identical input", async () => {
    const a = await provider.generateQuestions(request);
    const b = await provider.generateQuestions(request);
    expect(a).toEqual(b);
  });
});

describe("MockAiProvider.recommend", () => {
  const signals: RecommendationSignals = {
    accuracy: 45,
    frequentWrongPrompts: ["What is 1/2 + 1/4?"],
    lessonCompletionRate: 40,
    strongTopics: [{ accuracy: 90, topicName: "Bilangan Bulat" }],
    weakTopics: [{ accuracy: 30, topicName: "Pecahan" }],
  };

  it("recommends review + practice for weak topics and a lesson when completion is low", async () => {
    const result = await provider.recommend(signals);
    const kinds = result.recommendations.map((r) => r.kind);
    expect(kinds).toContain("TOPIC_REVIEW");
    expect(kinds).toContain("PRACTICE_QUESTIONS");
    expect(kinds).toContain("LESSON");
    expect(kinds).toContain("DIFFICULTY");
  });

  it("suggests starting easy when accuracy is very low", async () => {
    const result = await provider.recommend(signals);
    const difficulty = result.recommendations.find((r) => r.kind === "DIFFICULTY");
    expect(difficulty?.detail).toMatch(/mudah/);
  });
});
