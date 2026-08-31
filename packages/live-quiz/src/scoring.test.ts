import { describe, expect, it } from "vitest";

import { scoreLiveAnswer } from "./scoring";
import type { LiveQuestion } from "./types";

function mcQuestion(overrides: Partial<LiveQuestion> = {}): LiveQuestion {
  return {
    definition: { correctOptionId: "b", optionIds: ["a", "b", "c"], points: 100 },
    id: "q1",
    imageOptions: null,
    options: ["a", "b", "c"],
    points: 100,
    prompt: "Pick B",
    timeLimitSeconds: 20,
    type: "MULTIPLE_CHOICE",
    ...overrides,
  };
}

describe("scoreLiveAnswer", () => {
  it("awards full points for an instant correct answer", () => {
    const result = scoreLiveAnswer(mcQuestion(), { selectedOptionId: "b" }, 0);
    expect(result.correct).toBe(true);
    expect(result.pointsAwarded).toBe(100);
  });

  it("awards zero for an incorrect answer", () => {
    const result = scoreLiveAnswer(mcQuestion(), { selectedOptionId: "a" }, 0);
    expect(result.correct).toBe(false);
    expect(result.pointsAwarded).toBe(0);
  });

  it("reduces points as time is used (server-computed speed bonus)", () => {
    const question = mcQuestion();
    const fast = scoreLiveAnswer(question, { selectedOptionId: "b" }, 0);
    const mid = scoreLiveAnswer(question, { selectedOptionId: "b" }, 10_000);
    const slow = scoreLiveAnswer(question, { selectedOptionId: "b" }, 20_000);
    expect(fast.pointsAwarded).toBe(100);
    // Half the time used -> midpoint between floor (0.5) and 1.0 == 0.75.
    expect(mid.pointsAwarded).toBe(75);
    // All time used -> the floor (0.5).
    expect(slow.pointsAwarded).toBe(50);
  });

  it("does not vary by speed when the bonus is disabled", () => {
    const question = mcQuestion();
    const fast = scoreLiveAnswer(question, { selectedOptionId: "b" }, 0, { speedBonus: false });
    const slow = scoreLiveAnswer(question, { selectedOptionId: "b" }, 19_000, {
      speedBonus: false,
    });
    expect(fast.pointsAwarded).toBe(100);
    expect(slow.pointsAwarded).toBe(100);
  });

  it("scores a malformed answer as zero instead of throwing", () => {
    const result = scoreLiveAnswer(mcQuestion(), { garbage: true }, 0);
    expect(result.pointsAwarded).toBe(0);
    expect(result.correct).toBe(false);
  });

  it("gives ungraded POLL answers zero points", () => {
    const poll: LiveQuestion = {
      definition: { optionIds: ["yes", "no"] },
      id: "p1",
      imageOptions: null,
      options: ["yes", "no"],
      points: 100,
      prompt: "Do you like quizzes?",
      timeLimitSeconds: 20,
      type: "POLL",
    };
    const result = scoreLiveAnswer(poll, { selectedOptionId: "yes" }, 0);
    expect(result.pointsAwarded).toBe(0);
  });
});
