import { describe, expect, it } from "vitest";

import {
  DEFAULT_QUESTION_SECONDS,
  resolveQuestionTimeLimit,
  toLiveQuestions,
  type RawQuizQuestion,
} from "./repository";

const multipleChoice: RawQuizQuestion = {
  definition: { correctOptionId: "b", optionIds: ["a", "b", "c"], points: 100 },
  id: "q1",
  points: 100,
  prompt: "Capital of France?",
  type: "MULTIPLE_CHOICE",
};

describe("resolveQuestionTimeLimit", () => {
  it("uses the configured quiz time limit when set", () => {
    expect(resolveQuestionTimeLimit(45)).toBe(45);
  });

  it("falls back to the default when unset or non-positive", () => {
    expect(resolveQuestionTimeLimit(null)).toBe(DEFAULT_QUESTION_SECONDS);
    expect(resolveQuestionTimeLimit(undefined)).toBe(DEFAULT_QUESTION_SECONDS);
    expect(resolveQuestionTimeLimit(0)).toBe(DEFAULT_QUESTION_SECONDS);
    expect(resolveQuestionTimeLimit(-5)).toBe(DEFAULT_QUESTION_SECONDS);
  });
});

describe("toLiveQuestions — quiz time-limit threading (issue 3)", () => {
  it("threads the quiz's configured time limit into every question", () => {
    const [question] = toLiveQuestions([multipleChoice], 15);
    expect(question?.timeLimitSeconds).toBe(15);
    expect(question?.options).toEqual(["a", "b", "c"]);
  });

  it("falls back to the 20s default when the quiz sets no limit", () => {
    const [question] = toLiveQuestions([multipleChoice], null);
    expect(question?.timeLimitSeconds).toBe(DEFAULT_QUESTION_SECONDS);
  });

  it("keeps the full definition server-side for scoring, out of the public shape", () => {
    const [question] = toLiveQuestions([multipleChoice], 20);
    expect(question?.definition).toEqual(multipleChoice.definition);
  });
});

describe("toLiveQuestions — student-safe structured projections (issue 6)", () => {
  it("exposes MATCHING left prompts + a shuffled right pool WITHOUT the mapping", () => {
    const definition = { correctPairs: { l1: "r1", l2: "r2", l3: "r3" }, points: 30 };
    const [question] = toLiveQuestions(
      [{ definition, id: "m1", points: 30, prompt: "Match", type: "MATCHING" }],
      20,
    );
    expect(question?.matching?.leftIds).toEqual(["l1", "l2", "l3"]);
    expect([...(question?.matching?.rightIds ?? [])].sort()).toEqual(["r1", "r2", "r3"]);
    // The public projection never carries the correct left->right pairing.
    const publicShape = {
      id: question?.id,
      matching: question?.matching,
      options: question?.options,
      orderingItems: question?.orderingItems,
      type: question?.type,
    };
    expect(JSON.stringify(publicShape)).not.toContain("correctPairs");
    // ...but the server-only definition (the answer key) is preserved for scoring.
    expect(question?.definition).toEqual(definition);
  });

  it("dedupes and shuffles the MATCHING right pool", () => {
    const definition = { correctPairs: { l1: "r1", l2: "r1", l3: "r2" }, points: 30 };
    const [question] = toLiveQuestions(
      [{ definition, id: "m2", points: 30, prompt: "Match", type: "MATCHING" }],
      20,
    );
    expect(question?.matching?.leftIds).toEqual(["l1", "l2", "l3"]);
    expect([...(question?.matching?.rightIds ?? [])].sort()).toEqual(["r1", "r2"]);
  });

  it("exposes ORDERING items in a shuffled order, never the correct order key", () => {
    const definition = { correctOrder: ["a", "b", "c", "d"], points: 4 };
    const [question] = toLiveQuestions(
      [{ definition, id: "o1", points: 4, prompt: "Order", type: "ORDERING" }],
      20,
    );
    expect([...(question?.orderingItems ?? [])].sort()).toEqual(["a", "b", "c", "d"]);
    const publicShape = { id: question?.id, orderingItems: question?.orderingItems };
    expect(JSON.stringify(publicShape)).not.toContain("correctOrder");
  });

  it("exposes RATING bounds (ungraded — no answer key to leak)", () => {
    const definition = { max: 5, min: 1 };
    const [question] = toLiveQuestions(
      [{ definition, id: "r1", points: 0, prompt: "Rate", type: "RATING" }],
      20,
    );
    expect(question?.rating).toEqual({ max: 5, min: 1 });
  });

  it("leaves option/structured fields null for free-text types (answered via prompt)", () => {
    const [question] = toLiveQuestions(
      [
        {
          definition: { acceptableAnswers: ["paris"], points: 1 },
          id: "s1",
          points: 1,
          prompt: "Capital of France?",
          type: "SHORT_ANSWER",
        },
      ],
      20,
    );
    expect(question?.options).toBeNull();
    expect(question?.matching).toBeNull();
    expect(question?.orderingItems).toBeNull();
    expect(question?.rating).toBeNull();
    expect(question?.imageOptions).toBeNull();
  });

  it("exposes flat option ids for POLL (no correct answer to leak)", () => {
    const [question] = toLiveQuestions(
      [
        {
          definition: { optionIds: ["red", "green", "blue"] },
          id: "p1",
          points: 0,
          prompt: "Favourite colour?",
          type: "POLL",
        },
      ],
      20,
    );
    expect(question?.options).toEqual(["red", "green", "blue"]);
  });
});
