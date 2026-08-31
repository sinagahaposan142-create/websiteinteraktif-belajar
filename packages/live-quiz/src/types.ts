/**
 * Core value types for the live-quiz domain.
 *
 * Everything here is framework-agnostic (no Socket.IO, no Prisma, no Next). The
 * server adapter maps its persistence records into these types and maps these
 * types back out onto the wire; the browser client consumes the *public* subset
 * only.
 */
import type { QuestionType } from "@belajargratis/quiz-engine";

/** Lifecycle states of a live session. */
export type LiveSessionPhase = "lobby" | "asking" | "reviewing" | "finished";

/**
 * A single question loaded into a live session. `definition` holds the authoring
 * payload (correct answers / scoring keys) and is SERVER-ONLY — it is never
 * placed on a {@link PublicQuestion}.
 */
export interface LiveQuestion {
  readonly definition: unknown;
  readonly id: string;
  /** Renderable image options for IMAGE_CHOICE ({id,imageUrl}); else null. */
  readonly imageOptions: readonly PublicImageOption[] | null;
  /**
   * Renderable MATCHING items — the left prompts and the (shuffled) pool of
   * right options — WITHOUT the correct left→right mapping; else null.
   */
  readonly matching?: PublicMatching | null;
  /** Renderable flat option ids (MULTIPLE_CHOICE/SELECT/TRUE_FALSE/POLL); else null. */
  readonly options: readonly string[] | null;
  /** Renderable ORDERING items in a SHUFFLED order (never the correct order); else null. */
  readonly orderingItems?: readonly string[] | null;
  readonly points: number;
  readonly prompt: string;
  /** Renderable RATING scale bounds (ungraded; carries no answer key); else null. */
  readonly rating?: PublicRating | null;
  readonly timeLimitSeconds: number;
  readonly type: QuestionType;
}

export interface PublicImageOption {
  readonly id: string;
  readonly imageUrl: string;
}

/**
 * Student-safe MATCHING payload. `leftIds` are the prompts to be matched;
 * `rightIds` is the SHUFFLED pool of choices they can be matched to. The correct
 * left→right mapping (the answer key) is NEVER included — it stays server-only in
 * the question definition.
 */
export interface PublicMatching {
  readonly leftIds: readonly string[];
  readonly rightIds: readonly string[];
}

/** Student-safe RATING scale bounds. RATING is ungraded, so this leaks no key. */
export interface PublicRating {
  readonly max: number;
  readonly min: number;
}

/**
 * The student-safe view of a question sent in QUESTION_STARTED. It NEVER carries
 * the definition, correct answer, or explanation — only what is needed to render
 * and answer.
 */
export interface PublicQuestion {
  readonly id: string;
  readonly imageOptions: readonly PublicImageOption[] | null;
  /** 0-based index of this question within the quiz. */
  readonly index: number;
  /** MATCHING prompts + shuffled choice pool, WITHOUT the mapping; else null. */
  readonly matching?: PublicMatching | null;
  readonly options: readonly string[] | null;
  /** ORDERING items in a shuffled order (never the correct order); else null. */
  readonly orderingItems?: readonly string[] | null;
  readonly points: number;
  readonly prompt: string;
  /** RATING scale bounds (ungraded, no key); else null. */
  readonly rating?: PublicRating | null;
  readonly timeLimitSeconds: number;
  readonly total: number;
  readonly type: QuestionType;
}

/**
 * The reveal broadcast in QUESTION_ENDED, after the question closes. This is the
 * ONLY place a correct answer is exposed, and only when the session was created
 * with `revealAnswers` enabled.
 */
export interface PublicQuestionResult {
  readonly answeredCount: number;
  /** The correct answer, revealed only when the quiz permits it; else null. */
  readonly correctAnswer: unknown | null;
  readonly index: number;
  readonly questionId: string;
  readonly total: number;
}

/** A player's own private view of how they did on a question (sent only to them). */
export interface PlayerAnswerOutcome {
  readonly correct: boolean;
  readonly pointsAwarded: number;
  readonly questionId: string;
  /** Cumulative score after this question. */
  readonly totalScore: number;
}

export interface LeaderboardEntry {
  readonly nickname: string;
  readonly playerId: string;
  readonly rank: number;
  readonly score: number;
}

/** One entry of the top-3 podium computed on finish. */
export interface PodiumEntry {
  readonly nickname: string;
  readonly playerId: string;
  readonly rank: number;
  readonly score: number;
}

/** Per-player summary line in the final results. */
export interface PlayerResultSummary {
  readonly averageResponseMs: number | null;
  readonly correctCount: number;
  readonly nickname: string;
  readonly playerId: string;
  readonly rank: number;
  readonly score: number;
}

/** The final scoreboard produced when a session finishes. */
export interface FinalResults {
  readonly leaderboard: readonly LeaderboardEntry[];
  readonly playerCount: number;
  readonly podium: readonly PodiumEntry[];
  readonly questionCount: number;
  readonly sessionId: string;
  readonly summaries: readonly PlayerResultSummary[];
}

/** A view handed to a (re)connecting player so their screen can be restored. */
export interface PlayerView {
  readonly leaderboard: readonly LeaderboardEntry[];
  readonly phase: LiveSessionPhase;
  readonly playerId: string;
  /** The active question when phase === "asking"; else null. */
  readonly question: PublicQuestion | null;
  /** Absolute epoch-ms deadline when a question is active; else null. */
  readonly questionDeadline: number | null;
  readonly score: number;
  /** True when this player already submitted an answer to the active question. */
  readonly submittedCurrentQuestion: boolean;
}
