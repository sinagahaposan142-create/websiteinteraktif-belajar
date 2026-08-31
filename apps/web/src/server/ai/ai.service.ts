import {
  AiError,
  type AiProvider,
  type GenerateQuestionsRequest,
  type RateLimiter,
  type RecommendationSignals,
  validateGeneratedQuestions,
  type ValidatedGeneratedQuestion,
} from "@belajargratis/ai";
import {
  accuracy as computeAccuracy,
  percentage,
  round,
  strengths,
  topicMastery,
  weaknesses,
} from "@belajargratis/analytics";
import type { AuthenticatedUser } from "@belajargratis/shared-types";
import { AppError } from "@belajargratis/utils";
import type { GenerateQuestionsInput } from "@belajargratis/validation";

import * as analyticsRepository from "../analytics/analytics.repository";
import { getAiProvider, getAiRateLimiter } from "./ai.provider";

/**
 * AI application service. Enforces rate limiting, translates the pure-layer
 * AiError into safe transport AppErrors, validates all AI output before it ever
 * reaches a teacher, and NEVER auto-publishes generated questions — the service
 * only returns previews. Persisting an accepted question goes through the
 * existing quiz bank-question flow (teacher-owned), so acceptance is an explicit
 * teacher action, not an AI side effect.
 */

export interface GeneratedQuestionPreview {
  readonly definition: unknown;
  readonly difficulty: string;
  readonly explanation: string;
  readonly learningObjective: string;
  readonly points: number;
  readonly prompt: string;
  readonly type: string;
}

export interface GenerateQuestionsResponse {
  readonly provider: string;
  readonly questions: readonly GeneratedQuestionPreview[];
}

export interface RecommendationResponse {
  readonly provider: string;
  readonly recommendations: readonly {
    readonly detail: string;
    readonly kind: string;
    readonly target?: string;
    readonly title: string;
  }[];
}

/** Maps a pure-layer {@link AiError} into a safe, exposable transport error. */
function mapAiError(error: unknown): never {
  if (error instanceof AiError) {
    switch (error.code) {
      case "RATE_LIMITED":
        throw new AppError(error.message, {
          code: "BAD_REQUEST",
          details: error.retryAfterSeconds
            ? [{ field: "retryAfterSeconds", message: String(error.retryAfterSeconds) }]
            : undefined,
          expose: true,
          statusCode: 429,
        });
      case "INVALID_AI_OUTPUT":
        throw new AppError("The AI returned output we could not validate. Please try again.", {
          code: "INTERNAL_ERROR",
          expose: true,
          statusCode: 502,
        });
      case "PROVIDER_TIMEOUT":
      case "PROVIDER_UNAVAILABLE":
      default:
        throw new AppError("The AI service is temporarily unavailable. Please try again later.", {
          code: "DATABASE_UNAVAILABLE",
          expose: true,
          statusCode: 503,
        });
    }
  }
  throw error;
}

interface GenerateDeps {
  readonly provider?: AiProvider;
  readonly rateLimiter?: RateLimiter;
}

/**
 * Generates questions for a teacher and returns validated PREVIEWS only. The
 * teacher must explicitly accept (persist) via the bank-question flow — nothing
 * is published automatically.
 */
export async function generateQuestions(
  input: GenerateQuestionsInput,
  actor: AuthenticatedUser,
  deps: GenerateDeps = {},
): Promise<GenerateQuestionsResponse> {
  const limiter = deps.rateLimiter ?? getAiRateLimiter();
  const provider = deps.provider ?? getAiProvider();

  try {
    limiter.consume(`generate:${actor.id}`);
  } catch (error) {
    mapAiError(error);
  }

  const request: GenerateQuestionsRequest = {
    difficulty: input.difficulty,
    grade: input.grade,
    learningObjective: input.learningObjective,
    numberOfQuestions: input.numberOfQuestions,
    questionTypes: input.questionTypes,
    subject: input.subject,
    topic: input.topic,
  };

  let validated: ValidatedGeneratedQuestion[];
  let providerName: string;
  try {
    const result = await provider.generateQuestions(request);
    providerName = result.provider;
    validated = validateGeneratedQuestions(result.questions);
  } catch (error) {
    mapAiError(error);
  }

  return {
    provider: providerName,
    questions: validated.map((question) => ({
      definition: question.definition,
      difficulty: question.difficulty,
      explanation: question.explanation,
      learningObjective: question.learningObjective,
      points: question.points,
      prompt: question.prompt,
      type: question.type,
    })),
  };
}

interface RecommendDeps {
  readonly provider?: AiProvider;
  readonly rateLimiter?: RateLimiter;
}

/**
 * Builds recommendation signals for a learner from their REAL data (quiz
 * answers, topic accuracy, lesson completion) and asks the provider for
 * recommendations. Students may only request their own; a teacher/admin may
 * request for a student they are allowed to view (delegated to the analytics
 * authorization rules the caller already applied for the id).
 */
export async function recommendForStudent(
  studentId: string,
  actor: AuthenticatedUser,
  deps: RecommendDeps = {},
): Promise<RecommendationResponse> {
  if (actor.role === "STUDENT" && actor.id !== studentId) {
    throw new AppError("You can only request recommendations for yourself.", {
      code: "FORBIDDEN",
      expose: true,
      statusCode: 403,
    });
  }

  const limiter = deps.rateLimiter ?? getAiRateLimiter();
  const provider = deps.provider ?? getAiProvider();

  try {
    limiter.consume(`recommend:${actor.id}`);
  } catch (error) {
    mapAiError(error);
  }

  const [answers, lessonCompletion] = await Promise.all([
    analyticsRepository.listAnswerOutcomesForStudent(studentId),
    analyticsRepository.lessonCompletionForStudent(studentId),
  ]);

  const mastery = topicMastery(
    (() => {
      const byTopic = new Map<string, { correct: number; name: string; total: number }>();
      for (const answer of answers) {
        if (!answer.scored || answer.topicId === null) {
          continue;
        }
        const bucket = byTopic.get(answer.topicId) ?? {
          correct: 0,
          name: answer.topicName ?? "Untitled topic",
          total: 0,
        };
        bucket.total += 1;
        if (answer.isCorrect === true) {
          bucket.correct += 1;
        }
        byTopic.set(answer.topicId, bucket);
      }
      return [...byTopic.entries()].map(([topicId, bucket]) => ({
        correct: bucket.correct,
        topicId,
        topicName: bucket.name,
        total: bucket.total,
      }));
    })(),
  );

  const signals: RecommendationSignals = {
    accuracy: computeAccuracy(answers.map((a) => ({ isCorrect: a.isCorrect, scored: a.scored }))),
    frequentWrongPrompts: answers
      .filter((a) => a.scored && a.isCorrect === false)
      .map((a) => a.prompt)
      .slice(0, 5),
    lessonCompletionRate: round(percentage(lessonCompletion.completed, lessonCompletion.total)),
    strongTopics: strengths(mastery).map((t) => ({ accuracy: t.accuracy, topicName: t.topicName })),
    weakTopics: weaknesses(mastery).map((t) => ({ accuracy: t.accuracy, topicName: t.topicName })),
  };

  try {
    const result = await provider.recommend(signals);
    return {
      provider: result.provider,
      recommendations: result.recommendations.map((recommendation) => ({
        detail: recommendation.detail,
        kind: recommendation.kind,
        target: recommendation.target,
        title: recommendation.title,
      })),
    };
  } catch (error) {
    mapAiError(error);
  }
}
