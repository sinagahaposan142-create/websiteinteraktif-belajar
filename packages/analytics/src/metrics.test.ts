import { describe, expect, it } from "vitest";

import {
  accuracy,
  attemptResponseSeconds,
  attemptScorePercent,
  averageScorePercent,
  dailyTrend,
  difficultQuestions,
  percentage,
  questionAccuracies,
  strengths,
  studentImprovement,
  studentsNeedingAttention,
  topicMastery,
  weaknesses,
} from "./metrics";

describe("percentage & score", () => {
  it("returns 0 for a zero denominator", () => {
    expect(percentage(3, 0)).toBe(0);
  });

  it("computes an attempt score percent, or null when unscorable", () => {
    expect(
      attemptScorePercent({
        maxScore: 20,
        score: 15,
        startedAt: 0,
        studentId: "s",
        submittedAt: 1,
      }),
    ).toBe(75);
    expect(
      attemptScorePercent({ maxScore: 0, score: 0, startedAt: 0, studentId: "s", submittedAt: 1 }),
    ).toBeNull();
    expect(
      attemptScorePercent({
        maxScore: null,
        score: 5,
        startedAt: 0,
        studentId: "s",
        submittedAt: 1,
      }),
    ).toBeNull();
  });

  it("averages only scorable attempts", () => {
    const avg = averageScorePercent([
      { maxScore: 10, score: 5, startedAt: 0, studentId: "s", submittedAt: 1 },
      { maxScore: 10, score: 10, startedAt: 0, studentId: "s", submittedAt: 1 },
      { maxScore: null, score: null, startedAt: 0, studentId: "s", submittedAt: null },
    ]);
    expect(avg).toBe(75);
  });

  it("computes response time in seconds and never negative", () => {
    expect(
      attemptResponseSeconds({
        maxScore: 10,
        score: 5,
        startedAt: 1_000,
        studentId: "s",
        submittedAt: 61_000,
      }),
    ).toBe(60);
    expect(
      attemptResponseSeconds({
        maxScore: 10,
        score: 5,
        startedAt: 0,
        studentId: "s",
        submittedAt: null,
      }),
    ).toBeNull();
  });
});

describe("accuracy", () => {
  it("counts only scored answers", () => {
    expect(
      accuracy([
        { isCorrect: true, scored: true },
        { isCorrect: false, scored: true },
        { isCorrect: null, scored: false },
      ]),
    ).toBe(50);
  });

  it("returns 0 when there are no scored answers", () => {
    expect(accuracy([{ isCorrect: null, scored: false }])).toBe(0);
  });
});

describe("question difficulty", () => {
  const inputs = [
    { correct: 9, label: "Q1", questionId: "q1", total: 10 },
    { correct: 2, label: "Q2", questionId: "q2", total: 10 },
    { correct: 5, label: "Q3", questionId: "q3", total: 10 },
    { correct: 0, label: "Q4", questionId: "q4", total: 1 },
  ];

  it("orders per-question accuracy hardest-first", () => {
    expect(questionAccuracies(inputs).map((q) => q.questionId)).toEqual(["q4", "q2", "q3", "q1"]);
  });

  it("respects a minimum-attempts floor for 'difficult'", () => {
    const difficult = difficultQuestions(inputs, { limit: 2, minAttempts: 5 });
    expect(difficult.map((q) => q.questionId)).toEqual(["q2", "q3"]);
  });
});

describe("topic mastery, strengths, weaknesses", () => {
  const mastery = topicMastery([
    { correct: 9, topicId: "t1", topicName: "Aljabar", total: 10 },
    { correct: 4, topicId: "t2", topicName: "Geometri", total: 10 },
    { correct: 6, topicId: "t3", topicName: "Statistika", total: 10 },
  ]);

  it("orders mastery strongest-first", () => {
    expect(mastery.map((m) => m.topicId)).toEqual(["t1", "t3", "t2"]);
  });

  it("derives strengths and weaknesses by threshold", () => {
    expect(strengths(mastery).map((m) => m.topicId)).toEqual(["t1"]);
    expect(weaknesses(mastery).map((m) => m.topicId)).toEqual(["t2"]);
  });
});

describe("improvement", () => {
  it("compares late vs early halves", () => {
    const trend = studentImprovement("s1", [40, 50, 80, 90]);
    expect(trend.earlyAverage).toBe(45);
    expect(trend.lateAverage).toBe(85);
  });

  it("is flat for a single score", () => {
    const trend = studentImprovement("s1", [70]);
    expect(trend.earlyAverage).toBe(70);
    expect(trend.lateAverage).toBe(70);
  });
});

describe("students needing attention", () => {
  it("flags low score or low completion, worst-first", () => {
    const flagged = studentsNeedingAttention([
      { averageScore: 90, completionRate: 90, studentId: "ok" },
      { averageScore: 40, completionRate: 80, studentId: "low-score" },
      { averageScore: 80, completionRate: 20, studentId: "low-completion" },
    ]);
    expect(flagged.map((s) => s.studentId)).toEqual(["low-completion", "low-score"]);
  });
});

describe("dailyTrend", () => {
  it("buckets by UTC day with count and average, chronologically", () => {
    const day1 = Date.parse("2026-03-01T10:00:00Z");
    const day1b = Date.parse("2026-03-01T18:00:00Z");
    const day2 = Date.parse("2026-03-02T09:00:00Z");
    const trend = dailyTrend([
      { timestamp: day2, value: 100 },
      { timestamp: day1, value: 60 },
      { timestamp: day1b, value: 80 },
    ]);
    expect(trend).toEqual([
      { average: 70, count: 2, day: "2026-03-01" },
      { average: 100, count: 1, day: "2026-03-02" },
    ]);
  });
});
