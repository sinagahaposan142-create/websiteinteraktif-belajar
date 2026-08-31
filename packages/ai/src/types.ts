import type { QuestionType } from "@belajargratis/quiz-engine";

/**
 * Provider-agnostic contracts for the AI layer.
 *
 * The engine is pure and framework-free: it defines the {@link AiProvider}
 * interface plus the request/response shapes. Concrete providers (mock now, a
 * real LLM later) implement this interface. Because everything is expressed in
 * these types, a provider can be swapped without touching callers, and the mock
 * is a drop-in with the identical interface for development/tests.
 */

/** Question types the generator supports (subset shared with the quiz engine). */
export const AI_GENERATABLE_TYPES: readonly QuestionType[] = [
  "MULTIPLE_CHOICE",
  "MULTIPLE_SELECT",
  "TRUE_FALSE",
  "SHORT_ANSWER",
  "NUMERIC",
];

export type AiDifficulty = "EASY" | "MEDIUM" | "HARD";

export interface GenerateQuestionsRequest {
  readonly subject: string;
  readonly topic: string;
  readonly grade: string;
  readonly difficulty: AiDifficulty;
  readonly numberOfQuestions: number;
  readonly questionTypes: readonly QuestionType[];
  readonly learningObjective: string;
}

/**
 * A single AI-generated question in a NORMALIZED shape aligned with the quiz
 * engine's authoring definitions. `options`/`correctOptionIds` are present only
 * for option-based types; `acceptedAnswers` for text/numeric types. This is the
 * raw provider output — it MUST be validated before use.
 */
export interface GeneratedQuestion {
  readonly type: QuestionType;
  readonly prompt: string;
  readonly options?: readonly { readonly id: string; readonly text: string }[];
  readonly correctOptionIds?: readonly string[];
  readonly acceptedAnswers?: readonly string[];
  readonly explanation: string;
  readonly difficulty: AiDifficulty;
  readonly learningObjective: string;
  readonly points: number;
}

export interface GenerateQuestionsResult {
  readonly questions: readonly GeneratedQuestion[];
  readonly provider: string;
}

export interface RecommendationSignals {
  /** Overall quiz accuracy 0..100. */
  readonly accuracy: number;
  /** Topics the learner is weak in (accuracy ascending), name + accuracy. */
  readonly weakTopics: readonly { readonly topicName: string; readonly accuracy: number }[];
  /** Topics the learner is strong in. */
  readonly strongTopics: readonly { readonly topicName: string; readonly accuracy: number }[];
  /** Prompts of questions the learner most often got wrong. */
  readonly frequentWrongPrompts: readonly string[];
  /** Lesson completion rate 0..100. */
  readonly lessonCompletionRate: number;
}

export type RecommendationKind = "TOPIC_REVIEW" | "PRACTICE_QUESTIONS" | "LESSON" | "DIFFICULTY";

export interface Recommendation {
  readonly kind: RecommendationKind;
  readonly title: string;
  readonly detail: string;
  /** Optional target (e.g. topic name) the recommendation refers to. */
  readonly target?: string;
}

export interface RecommendationResult {
  readonly recommendations: readonly Recommendation[];
  readonly provider: string;
}

/**
 * The provider abstraction. A concrete provider only needs to implement these
 * two methods; the application selects a provider at the boundary. Providers
 * must NEVER receive an API key from the frontend — keys come from server-side
 * config only, and the provider is constructed on the server.
 */
export interface AiProvider {
  readonly name: string;
  generateQuestions(request: GenerateQuestionsRequest): Promise<GenerateQuestionsResult>;
  recommend(signals: RecommendationSignals): Promise<RecommendationResult>;
}
