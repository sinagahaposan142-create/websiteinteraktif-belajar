import { describe, expect, it } from "vitest";

import { EngineError } from "./errors";
import { getHandler, hasHandler, registerHandler } from "./registry";
import { scoreAnswer, scoreAttempt } from "./scoring";
import type { QuestionType, QuestionTypeHandler } from "./types";
import { QUESTION_TYPES } from "./types";

describe("registry", () => {
  it("has a handler registered for every one of the 11 question types", () => {
    expect(QUESTION_TYPES).toHaveLength(11);
    for (const type of QUESTION_TYPES) {
      expect(hasHandler(type)).toBe(true);
      expect(getHandler(type).type).toBe(type);
    }
  });

  it("throws UNKNOWN_QUESTION_TYPE for an unregistered type", () => {
    expect(() => getHandler("DOES_NOT_EXIST" as QuestionType)).toThrowError(EngineError);
    try {
      getHandler("DOES_NOT_EXIST" as QuestionType);
    } catch (error) {
      expect(error).toBeInstanceOf(EngineError);
      expect((error as EngineError).code).toBe("UNKNOWN_QUESTION_TYPE");
    }
  });

  it("supports adding a new type via registerHandler with no driver change", () => {
    const customType = "CUSTOM_TEST_TYPE" as QuestionType;
    const handler: QuestionTypeHandler<{ points: number }, { value: number }> = {
      graded: true,
      type: customType,
      normalizeAnswer(rawAnswer) {
        return { value: (rawAnswer as { value: number }).value };
      },
      score(answer, definition) {
        const isCorrect = answer.value === 42;
        return {
          isCorrect,
          pointsAwarded: isCorrect ? definition.points : 0,
          pointsPossible: definition.points,
          scored: true,
        };
      },
      validateAuthoring() {
        return { points: 5 };
      },
    };
    registerHandler(handler);
    // The scoring driver dispatches purely via the registry.
    const result = scoreAnswer(customType, { value: 42 }, {});
    expect(result.pointsAwarded).toBe(5);
    expect(result.isCorrect).toBe(true);
  });
});

describe("MULTIPLE_CHOICE", () => {
  const definition = { correctOptionId: "b", optionIds: ["a", "b", "c"], points: 2 };

  it("awards full points for the correct option", () => {
    const result = scoreAnswer("MULTIPLE_CHOICE", { selectedOptionId: "b" }, definition);
    expect(result).toEqual({ isCorrect: true, pointsAwarded: 2, pointsPossible: 2, scored: true });
  });

  it("awards zero for an incorrect option", () => {
    const result = scoreAnswer("MULTIPLE_CHOICE", { selectedOptionId: "a" }, definition);
    expect(result.isCorrect).toBe(false);
    expect(result.pointsAwarded).toBe(0);
  });

  it("rejects an unknown option id", () => {
    expect(() =>
      scoreAnswer("MULTIPLE_CHOICE", { selectedOptionId: "z" }, definition),
    ).toThrowError(EngineError);
  });

  it("rejects malformed authoring (correct not in options)", () => {
    expect(() =>
      scoreAnswer(
        "MULTIPLE_CHOICE",
        { selectedOptionId: "a" },
        {
          correctOptionId: "z",
          optionIds: ["a", "b"],
        },
      ),
    ).toThrowError(EngineError);
  });
});

describe("MULTIPLE_SELECT", () => {
  const definition = {
    correctOptionIds: ["a", "b"],
    optionIds: ["a", "b", "c", "d"],
    points: 4,
  };

  it("awards full points and isCorrect for the exact correct set", () => {
    const result = scoreAnswer("MULTIPLE_SELECT", { selectedOptionIds: ["a", "b"] }, definition);
    expect(result).toEqual({ isCorrect: true, pointsAwarded: 4, pointsPossible: 4, scored: true });
  });

  it("awards partial credit for one correct selection", () => {
    // 1 correct - 0 wrong = 1/2 => 2 points
    const result = scoreAnswer("MULTIPLE_SELECT", { selectedOptionIds: ["a"] }, definition);
    expect(result.isCorrect).toBe(false);
    expect(result.pointsAwarded).toBe(2);
  });

  it("penalizes wrong selections and floors at zero", () => {
    // 1 correct - 1 wrong = 0/2 => 0 points
    const result = scoreAnswer("MULTIPLE_SELECT", { selectedOptionIds: ["a", "c"] }, definition);
    expect(result.pointsAwarded).toBe(0);
    // 0 correct - 2 wrong => floored at 0
    const worse = scoreAnswer("MULTIPLE_SELECT", { selectedOptionIds: ["c", "d"] }, definition);
    expect(worse.pointsAwarded).toBe(0);
  });

  it("respects allowPartialCredit=false (all-or-nothing)", () => {
    const result = scoreAnswer("MULTIPLE_SELECT", { selectedOptionIds: ["a"] }, definition, {
      allowPartialCredit: false,
    });
    expect(result.pointsAwarded).toBe(0);
  });

  it("handles an empty answer as zero", () => {
    const result = scoreAnswer("MULTIPLE_SELECT", { selectedOptionIds: [] }, definition);
    expect(result.pointsAwarded).toBe(0);
    expect(result.isCorrect).toBe(false);
  });
});

describe("TRUE_FALSE", () => {
  const definition = { correctValue: true, points: 1 };

  it("scores a correct boolean", () => {
    expect(scoreAnswer("TRUE_FALSE", { value: true }, definition).isCorrect).toBe(true);
  });

  it("scores an incorrect boolean", () => {
    const result = scoreAnswer("TRUE_FALSE", { value: false }, definition);
    expect(result.isCorrect).toBe(false);
    expect(result.pointsAwarded).toBe(0);
  });

  it("rejects a non-boolean answer", () => {
    expect(() => scoreAnswer("TRUE_FALSE", { value: "yes" }, definition)).toThrowError(EngineError);
  });
});

describe("SHORT_ANSWER", () => {
  const definition = { acceptableAnswers: ["Paris", "Paris, France"], points: 3 };

  it("matches case- and whitespace-insensitively", () => {
    const result = scoreAnswer("SHORT_ANSWER", { text: "  paris  " }, definition);
    expect(result.isCorrect).toBe(true);
    expect(result.pointsAwarded).toBe(3);
  });

  it("matches alternate acceptable answers with collapsed whitespace", () => {
    const result = scoreAnswer("SHORT_ANSWER", { text: "paris,   france" }, definition);
    expect(result.isCorrect).toBe(true);
  });

  it("marks an incorrect answer as zero", () => {
    const result = scoreAnswer("SHORT_ANSWER", { text: "London" }, definition);
    expect(result.isCorrect).toBe(false);
    expect(result.pointsAwarded).toBe(0);
  });

  it("rejects a non-string answer", () => {
    expect(() => scoreAnswer("SHORT_ANSWER", { text: 5 }, definition)).toThrowError(EngineError);
  });
});

describe("FILL_IN_THE_BLANK", () => {
  const definition = {
    blanks: [["red"], ["blue", "azure"]],
    points: 4,
  };

  it("awards full points when all blanks are correct (normalized)", () => {
    const result = scoreAnswer("FILL_IN_THE_BLANK", { values: [" RED ", "Azure"] }, definition);
    expect(result).toEqual({ isCorrect: true, pointsAwarded: 4, pointsPossible: 4, scored: true });
  });

  it("awards partial credit per blank", () => {
    const result = scoreAnswer("FILL_IN_THE_BLANK", { values: ["red", "green"] }, definition);
    expect(result.isCorrect).toBe(false);
    expect(result.pointsAwarded).toBe(2);
  });

  it("respects allowPartialCredit=false", () => {
    const result = scoreAnswer("FILL_IN_THE_BLANK", { values: ["red", "green"] }, definition, {
      allowPartialCredit: false,
    });
    expect(result.pointsAwarded).toBe(0);
  });

  it("rejects a wrong number of values", () => {
    expect(() => scoreAnswer("FILL_IN_THE_BLANK", { values: ["red"] }, definition)).toThrowError(
      EngineError,
    );
  });
});

describe("MATCHING", () => {
  const definition = { correctPairs: { l1: "r1", l2: "r2", l3: "r3" }, points: 6 };

  it("awards full points for all correct pairs", () => {
    const result = scoreAnswer("MATCHING", { pairs: { l1: "r1", l2: "r2", l3: "r3" } }, definition);
    expect(result).toEqual({ isCorrect: true, pointsAwarded: 6, pointsPossible: 6, scored: true });
  });

  it("awards partial credit for a fraction of correct pairs", () => {
    // 2 of 3 correct => 4 points
    const result = scoreAnswer("MATCHING", { pairs: { l1: "r1", l2: "r2", l3: "rX" } }, definition);
    expect(result.isCorrect).toBe(false);
    expect(result.pointsAwarded).toBe(4);
  });

  it("treats an omitted left item as incorrect", () => {
    const result = scoreAnswer("MATCHING", { pairs: { l1: "r1" } }, definition);
    expect(result.pointsAwarded).toBe(2);
  });

  it("rejects an unknown left id", () => {
    expect(() => scoreAnswer("MATCHING", { pairs: { lZ: "r1" } }, definition)).toThrowError(
      EngineError,
    );
  });
});

describe("ORDERING", () => {
  const definition = { correctOrder: ["a", "b", "c", "d"], points: 4 };

  it("awards full points for the exact sequence", () => {
    const result = scoreAnswer("ORDERING", { order: ["a", "b", "c", "d"] }, definition);
    expect(result).toEqual({ isCorrect: true, pointsAwarded: 4, pointsPossible: 4, scored: true });
  });

  it("awards partial credit for correctly-placed positions", () => {
    // a,b correct; c,d swapped => 2 of 4 => 2 points
    const result = scoreAnswer("ORDERING", { order: ["a", "b", "d", "c"] }, definition);
    expect(result.isCorrect).toBe(false);
    expect(result.pointsAwarded).toBe(2);
  });

  it("respects allowPartialCredit=false", () => {
    const result = scoreAnswer("ORDERING", { order: ["a", "b", "d", "c"] }, definition, {
      allowPartialCredit: false,
    });
    expect(result.pointsAwarded).toBe(0);
  });

  it("rejects a permutation with unknown or duplicate ids", () => {
    expect(() => scoreAnswer("ORDERING", { order: ["a", "b", "c", "z"] }, definition)).toThrowError(
      EngineError,
    );
    expect(() => scoreAnswer("ORDERING", { order: ["a", "a", "c", "d"] }, definition)).toThrowError(
      EngineError,
    );
  });
});

describe("NUMERIC", () => {
  it("accepts a value within absolute tolerance", () => {
    const definition = { points: 2, target: 10, tolerance: 0.5 };
    expect(scoreAnswer("NUMERIC", { value: 10.4 }, definition).isCorrect).toBe(true);
    // boundary is inclusive
    expect(scoreAnswer("NUMERIC", { value: 10.5 }, definition).isCorrect).toBe(true);
  });

  it("rejects a value outside absolute tolerance", () => {
    const definition = { points: 2, target: 10, tolerance: 0.5 };
    const result = scoreAnswer("NUMERIC", { value: 11 }, definition);
    expect(result.isCorrect).toBe(false);
    expect(result.pointsAwarded).toBe(0);
  });

  it("supports relative tolerance", () => {
    const definition = { points: 2, target: 200, tolerance: 0.05, toleranceType: "RELATIVE" };
    // 5% of 200 = 10 window
    expect(scoreAnswer("NUMERIC", { value: 209 }, definition).isCorrect).toBe(true);
    expect(scoreAnswer("NUMERIC", { value: 212 }, definition).isCorrect).toBe(false);
  });

  it("defaults tolerance to exact match", () => {
    const definition = { points: 1, target: 7 };
    expect(scoreAnswer("NUMERIC", { value: 7 }, definition).isCorrect).toBe(true);
    expect(scoreAnswer("NUMERIC", { value: 7.01 }, definition).isCorrect).toBe(false);
  });

  it("rejects a non-finite answer", () => {
    expect(() => scoreAnswer("NUMERIC", { value: "NaN" }, { points: 1, target: 7 })).toThrowError(
      EngineError,
    );
  });
});

describe("IMAGE_CHOICE", () => {
  const definition = {
    correctOptionId: "img2",
    options: [
      { id: "img1", imageUrl: "https://example.test/1.png" },
      { id: "img2", imageUrl: "https://example.test/2.png" },
    ],
    points: 2,
  };

  it("scores a correct image choice", () => {
    const result = scoreAnswer("IMAGE_CHOICE", { selectedOptionId: "img2" }, definition);
    expect(result.isCorrect).toBe(true);
    expect(result.pointsAwarded).toBe(2);
  });

  it("scores an incorrect image choice as zero", () => {
    const result = scoreAnswer("IMAGE_CHOICE", { selectedOptionId: "img1" }, definition);
    expect(result.isCorrect).toBe(false);
    expect(result.pointsAwarded).toBe(0);
  });

  it("rejects an unknown image option", () => {
    expect(() =>
      scoreAnswer("IMAGE_CHOICE", { selectedOptionId: "imgZ" }, definition),
    ).toThrowError(EngineError);
  });
});

describe("POLL (ungraded)", () => {
  const definition = { optionIds: ["yes", "no"] };

  it("returns scored=false with zero points and never throws for a valid choice", () => {
    const result = scoreAnswer("POLL", { selectedOptionId: "yes" }, definition);
    expect(result).toEqual({
      isCorrect: false,
      pointsAwarded: 0,
      pointsPossible: 0,
      scored: false,
    });
  });

  it("scoring is the same regardless of which option is chosen", () => {
    const a = scoreAnswer("POLL", { selectedOptionId: "yes" }, definition);
    const b = scoreAnswer("POLL", { selectedOptionId: "no" }, definition);
    expect(a).toEqual(b);
  });

  it("still validates the answer shape", () => {
    expect(() => scoreAnswer("POLL", { selectedOptionId: "maybe" }, definition)).toThrowError(
      EngineError,
    );
  });

  it("the handler is marked ungraded", () => {
    expect(getHandler("POLL").graded).toBe(false);
  });
});

describe("RATING (ungraded)", () => {
  const definition = { max: 5, min: 1 };

  it("returns scored=false with zero points and never throws for a valid rating", () => {
    const result = scoreAnswer("RATING", { value: 4 }, definition);
    expect(result).toEqual({
      isCorrect: false,
      pointsAwarded: 0,
      pointsPossible: 0,
      scored: false,
    });
  });

  it("rejects an out-of-range rating", () => {
    expect(() => scoreAnswer("RATING", { value: 6 }, definition)).toThrowError(EngineError);
  });

  it("rejects a non-integer rating", () => {
    expect(() => scoreAnswer("RATING", { value: 3.5 }, definition)).toThrowError(EngineError);
  });

  it("the handler is marked ungraded", () => {
    expect(getHandler("RATING").graded).toBe(false);
  });
});

describe("scoreAttempt aggregation", () => {
  it("aggregates awarded/possible across graded questions and ignores ungraded", () => {
    const result = scoreAttempt([
      {
        definition: { correctOptionId: "b", optionIds: ["a", "b"], points: 2 },
        questionType: "MULTIPLE_CHOICE",
        rawAnswer: { selectedOptionId: "b" },
      },
      {
        definition: { correctOptionIds: ["a", "b"], optionIds: ["a", "b", "c"], points: 4 },
        questionType: "MULTIPLE_SELECT",
        rawAnswer: { selectedOptionIds: ["a"] },
      },
      {
        definition: { optionIds: ["yes", "no"] },
        questionType: "POLL",
        rawAnswer: { selectedOptionId: "yes" },
      },
      {
        definition: { max: 5, min: 1 },
        questionType: "RATING",
        rawAnswer: { value: 5 },
      },
    ]);

    // MULTIPLE_CHOICE: 2/2, MULTIPLE_SELECT partial: 2/4. Ungraded contribute nothing.
    expect(result.totalAwarded).toBe(4);
    expect(result.totalPossible).toBe(6);
    expect(result.questions).toHaveLength(4);
    expect(result.questions[2]?.scored).toBe(false);
    expect(result.questions[3]?.scored).toBe(false);
  });

  it("produces zero totals for an all-ungraded attempt", () => {
    const result = scoreAttempt([
      {
        definition: { optionIds: ["yes", "no"] },
        questionType: "POLL",
        rawAnswer: { selectedOptionId: "no" },
      },
    ]);
    expect(result.totalAwarded).toBe(0);
    expect(result.totalPossible).toBe(0);
  });
});
