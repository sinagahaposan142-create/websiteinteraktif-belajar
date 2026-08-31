import { describe, expect, it } from "vitest";

import { validateGeneratedQuestion, validateGeneratedQuestions } from "./validate-output";

const validMc = {
  correctOptionIds: ["a"],
  difficulty: "MEDIUM",
  explanation: "Because A is correct.",
  learningObjective: "Understand X",
  options: [
    { id: "a", text: "Right" },
    { id: "b", text: "Wrong" },
  ],
  points: 1,
  prompt: "Which is correct?",
  type: "MULTIPLE_CHOICE",
};

describe("validateGeneratedQuestion", () => {
  it("accepts a well-formed multiple-choice question and normalizes the definition", () => {
    const result = validateGeneratedQuestion(validMc);
    expect(result.type).toBe("MULTIPLE_CHOICE");
    expect(result.definition).toMatchObject({ correctOptionId: "a", optionIds: ["a", "b"] });
  });

  it("rejects a non-object", () => {
    expect(() => validateGeneratedQuestion(null)).toThrowError(/must be an object/);
  });

  it("rejects an unsupported type", () => {
    expect(() => validateGeneratedQuestion({ ...validMc, type: "MATCHING" })).toThrowError(
      /Unsupported/,
    );
  });

  it("rejects an empty prompt", () => {
    expect(() => validateGeneratedQuestion({ ...validMc, prompt: "  " })).toThrowError(/prompt/);
  });

  it("rejects a missing explanation", () => {
    expect(() => validateGeneratedQuestion({ ...validMc, explanation: "" })).toThrowError(
      /explanation/,
    );
  });

  it("rejects a bad difficulty", () => {
    expect(() => validateGeneratedQuestion({ ...validMc, difficulty: "SUPER" })).toThrowError(
      /difficulty/,
    );
  });

  it("rejects a multiple-choice question whose correct option is not in the options", () => {
    expect(() => validateGeneratedQuestion({ ...validMc, correctOptionIds: ["zzz"] })).toThrowError(
      /engine validation/,
    );
  });

  it("validates a true/false question", () => {
    const result = validateGeneratedQuestion({
      correctOptionIds: ["true"],
      difficulty: "EASY",
      explanation: "It is true.",
      learningObjective: "Know Y",
      points: 1,
      prompt: "The sky is blue?",
      type: "TRUE_FALSE",
    });
    expect(result.definition).toMatchObject({ correctValue: true });
  });

  it("validates a numeric question", () => {
    const result = validateGeneratedQuestion({
      acceptedAnswers: ["42"],
      difficulty: "HARD",
      explanation: "The answer is 42.",
      learningObjective: "Compute",
      points: 2,
      prompt: "6 x 7?",
      type: "NUMERIC",
    });
    expect(result.definition).toMatchObject({ target: 42, tolerance: 0 });
  });

  it("rejects a numeric question with a non-numeric answer", () => {
    expect(() =>
      validateGeneratedQuestion({
        acceptedAnswers: ["not-a-number"],
        difficulty: "EASY",
        explanation: "x",
        learningObjective: "y",
        points: 1,
        prompt: "?",
        type: "NUMERIC",
      }),
    ).toThrowError(/finite numeric/);
  });
});

describe("validateGeneratedQuestions", () => {
  it("rejects an empty batch", () => {
    expect(() => validateGeneratedQuestions([])).toThrowError(/no questions/);
  });

  it("validates each question in a batch", () => {
    expect(validateGeneratedQuestions([validMc, validMc])).toHaveLength(2);
  });
});
