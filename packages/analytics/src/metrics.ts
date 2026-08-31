/**
 * Pure analytics aggregation helpers — no Prisma, no Next, no IO.
 *
 * The application layer loads raw rows from the database (through the repository
 * layer) and feeds plain typed structures to these functions, which compute the
 * derived metrics. Keeping the math pure means every metric is deterministic and
 * unit-testable without a database, and the same helpers can be reused across
 * the teacher/student/parent/admin views.
 */

/** Rounds to a fixed number of decimal places (default 1). */
export function round(value: number, decimals = 1): number {
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
}

/** Arithmetic mean of a list, or 0 for an empty list. */
export function average(values: readonly number[]): number {
  if (values.length === 0) {
    return 0;
  }
  const total = values.reduce((sum, value) => sum + value, 0);
  return total / values.length;
}

/** Percentage (0..100) of `part` out of `whole`; 0 when whole is 0. */
export function percentage(part: number, whole: number): number {
  if (whole <= 0) {
    return 0;
  }
  return (part / whole) * 100;
}

export interface GradedAttempt {
  readonly maxScore: number | null;
  readonly score: number | null;
  readonly startedAt: number;
  readonly studentId: string;
  readonly submittedAt: number | null;
}

/** Score percent (0..100) for a graded attempt, or null when not scorable. */
export function attemptScorePercent(attempt: GradedAttempt): number | null {
  if (attempt.score === null || attempt.maxScore === null || attempt.maxScore <= 0) {
    return null;
  }
  return percentage(attempt.score, attempt.maxScore);
}

/** Average score percent across graded attempts (ignores unscorable ones). */
export function averageScorePercent(attempts: readonly GradedAttempt[]): number {
  const percents = attempts
    .map(attemptScorePercent)
    .filter((value): value is number => value !== null);
  return round(average(percents));
}

/** Response time in seconds for a submitted attempt, or null if unsubmitted. */
export function attemptResponseSeconds(attempt: GradedAttempt): number | null {
  if (attempt.submittedAt === null) {
    return null;
  }
  return Math.max(0, (attempt.submittedAt - attempt.startedAt) / 1000);
}

export interface AnswerOutcome {
  readonly isCorrect: boolean | null;
  /** Whether this answer counts toward accuracy (ungraded poll/rating do not). */
  readonly scored: boolean;
}

/** Accuracy (0..100): correct scored answers over all scored answers. */
export function accuracy(answers: readonly AnswerOutcome[]): number {
  const scored = answers.filter((answer) => answer.scored);
  if (scored.length === 0) {
    return 0;
  }
  const correct = scored.filter((answer) => answer.isCorrect === true).length;
  return round(percentage(correct, scored.length));
}

export interface QuestionAccuracyInput {
  readonly correct: number;
  readonly label: string;
  readonly questionId: string;
  readonly total: number;
}

export interface QuestionAccuracy {
  readonly accuracy: number;
  readonly label: string;
  readonly questionId: string;
  readonly total: number;
}

/** Per-question accuracy, sorted hardest-first (lowest accuracy first). */
export function questionAccuracies(inputs: readonly QuestionAccuracyInput[]): QuestionAccuracy[] {
  return inputs
    .map((input) => ({
      accuracy: round(percentage(input.correct, input.total)),
      label: input.label,
      questionId: input.questionId,
      total: input.total,
    }))
    .sort((a, b) => a.accuracy - b.accuracy || b.total - a.total);
}

/**
 * The `limit` hardest questions among those with at least `minAttempts`
 * responses (so a single unlucky attempt does not dominate "difficult").
 */
export function difficultQuestions(
  inputs: readonly QuestionAccuracyInput[],
  options: { readonly limit?: number; readonly minAttempts?: number } = {},
): QuestionAccuracy[] {
  const minAttempts = options.minAttempts ?? 1;
  const limit = options.limit ?? 5;
  return questionAccuracies(inputs)
    .filter((question) => question.total >= minAttempts)
    .slice(0, limit);
}

export interface TopicAccuracyInput {
  readonly correct: number;
  readonly topicId: string;
  readonly topicName: string;
  readonly total: number;
}

export interface TopicMastery {
  readonly accuracy: number;
  readonly topicId: string;
  readonly topicName: string;
  readonly total: number;
}

/** Topic mastery sorted strongest-first (highest accuracy first). */
export function topicMastery(inputs: readonly TopicAccuracyInput[]): TopicMastery[] {
  return inputs
    .map((input) => ({
      accuracy: round(percentage(input.correct, input.total)),
      topicId: input.topicId,
      topicName: input.topicName,
      total: input.total,
    }))
    .sort((a, b) => b.accuracy - a.accuracy || b.total - a.total);
}

/** Strengths: topics at/above `threshold` accuracy (default 75), strongest first. */
export function strengths(mastery: readonly TopicMastery[], threshold = 75): TopicMastery[] {
  return mastery.filter((topic) => topic.accuracy >= threshold);
}

/** Weaknesses: topics below `threshold` accuracy (default 50), weakest first. */
export function weaknesses(mastery: readonly TopicMastery[], threshold = 50): TopicMastery[] {
  return [...mastery]
    .filter((topic) => topic.accuracy < threshold)
    .sort((a, b) => a.accuracy - b.accuracy);
}

export interface StudentTrend {
  readonly earlyAverage: number;
  readonly lateAverage: number;
  readonly studentId: string;
}

/** Improvement delta (late minus early average score percent) per student. */
export function improvement(trend: StudentTrend): number {
  return round(trend.lateAverage - trend.earlyAverage);
}

/**
 * Splits a student's chronologically-ordered score percents into an early and
 * late half to measure improvement. Fewer than two scores yields a zero delta.
 */
export function studentImprovement(
  studentId: string,
  chronologicalPercents: readonly number[],
): StudentTrend {
  if (chronologicalPercents.length < 2) {
    const only = chronologicalPercents[0] ?? 0;
    return { earlyAverage: round(only), lateAverage: round(only), studentId };
  }
  const midpoint = Math.floor(chronologicalPercents.length / 2);
  const early = chronologicalPercents.slice(0, midpoint);
  const late = chronologicalPercents.slice(midpoint);
  return {
    earlyAverage: round(average(early)),
    lateAverage: round(average(late)),
    studentId,
  };
}

export interface StudentSignal {
  readonly averageScore: number;
  readonly completionRate: number;
  readonly studentId: string;
}

/**
 * Flags students needing attention: low average score OR low completion rate.
 * Returned worst-first by a combined signal so a teacher sees priorities.
 */
export function studentsNeedingAttention(
  signals: readonly StudentSignal[],
  options: { readonly scoreThreshold?: number; readonly completionThreshold?: number } = {},
): StudentSignal[] {
  const scoreThreshold = options.scoreThreshold ?? 60;
  const completionThreshold = options.completionThreshold ?? 50;
  return signals
    .filter(
      (signal) =>
        signal.averageScore < scoreThreshold || signal.completionRate < completionThreshold,
    )
    .sort((a, b) => a.averageScore + a.completionRate - (b.averageScore + b.completionRate));
}

export interface TimeBucketInput {
  readonly timestamp: number;
  readonly value: number;
}

export interface TrendPoint {
  readonly average: number;
  readonly count: number;
  readonly day: string;
}

function toDayKey(epochMs: number): string {
  return new Date(epochMs).toISOString().slice(0, 10);
}

/**
 * Buckets timestamped values by UTC day and returns chronologically-ordered
 * points with per-day count and average. Suitable for line/area trend charts.
 */
export function dailyTrend(inputs: readonly TimeBucketInput[]): TrendPoint[] {
  const byDay = new Map<string, number[]>();
  for (const input of inputs) {
    const day = toDayKey(input.timestamp);
    const bucket = byDay.get(day);
    if (bucket) {
      bucket.push(input.value);
    } else {
      byDay.set(day, [input.value]);
    }
  }
  return [...byDay.entries()]
    .map(([day, values]) => ({ average: round(average(values)), count: values.length, day }))
    .sort((a, b) => a.day.localeCompare(b.day));
}
