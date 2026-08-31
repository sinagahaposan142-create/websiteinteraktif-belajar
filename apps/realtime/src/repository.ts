/**
 * Persistence boundary for the realtime service.
 *
 * The AUTHORITATIVE live state (players, timing, running scores) lives in memory
 * in {@link import("./session-manager").SessionManager}. This repository only
 * (a) loads a host's published quiz + questions to seed a session, and
 * (b) persists the FINAL scoreboard when a session finishes. Everything is
 * expressed behind {@link LiveQuizRepository} so tests inject an in-memory fake
 * and run with NO database.
 */
import { getDatabase } from "@belajargratis/database";
import type {
  FinalResults,
  LiveQuestion,
  PublicImageOption,
  PublicMatching,
  PublicRating,
} from "@belajargratis/live-quiz";
import type { QuestionType } from "@belajargratis/quiz-engine";

/** The default per-question countdown, in seconds, when the quiz sets no limit. */
export const DEFAULT_QUESTION_SECONDS = 20;

export interface LoadedQuiz {
  readonly questions: readonly LiveQuestion[];
  /** Whether QUESTION_ENDED may reveal the correct answer (quiz setting). */
  readonly revealAnswers: boolean;
  readonly title: string;
}

export interface PersistFinalResultsInput {
  readonly endedAt: Date;
  readonly hostId: string;
  readonly pin: string;
  readonly quizId: string;
  readonly results: FinalResults;
  readonly startedAt: Date | null;
}

export interface LiveQuizRepository {
  /**
   * Loads a quiz the host owns, mapped into live questions. Returns null when
   * the quiz does not exist, is not owned by the host, or has no questions.
   */
  loadQuizForHost(quizId: string, hostId: string): Promise<LoadedQuiz | null>;
  /** Persists the final session + participant scoreboard. */
  persistFinalResults(input: PersistFinalResultsInput): Promise<void>;
}

/** The raw quiz-question shape this module maps into a {@link LiveQuestion}. */
export interface RawQuizQuestion {
  readonly definition: unknown;
  readonly id: string;
  readonly points: number;
  readonly prompt: string;
  readonly type: QuestionType;
}

// --- Student-safe option extraction (mirrors the Phase 6 quiz service) ---

function asRecord(value: unknown): Record<string, unknown> | null {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function isStringArray(value: unknown): value is readonly string[] {
  return Array.isArray(value) && value.every((entry): entry is string => typeof entry === "string");
}

/**
 * Fisher-Yates shuffle over a COPY (never mutates the input). Used to present
 * ORDERING items / MATCHING right-hand choices in a scrambled order so their
 * position carries no information about the correct answer.
 */
function shuffle<T>(input: readonly T[]): T[] {
  const items = [...input];
  for (let i = items.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    const a = items[i];
    const b = items[j];
    if (a !== undefined && b !== undefined) {
      items[i] = b;
      items[j] = a;
    }
  }
  return items;
}

/** Flat option ids for MULTIPLE_CHOICE / MULTIPLE_SELECT / TRUE_FALSE / POLL; else null. */
function publicOptions(definition: unknown): readonly string[] | null {
  const record = asRecord(definition);
  const optionIds = record?.["optionIds"];
  return isStringArray(optionIds) ? optionIds : null;
}

/** {id,imageUrl} pairs for IMAGE_CHOICE (never the correct option); else null. */
function publicImageOptions(definition: unknown): readonly PublicImageOption[] | null {
  const record = asRecord(definition);
  const options = record?.["options"];
  if (!Array.isArray(options)) {
    return null;
  }
  const parsed: PublicImageOption[] = [];
  for (const option of options) {
    const optionRecord = asRecord(option);
    const id = optionRecord?.["id"];
    const imageUrl = optionRecord?.["imageUrl"];
    if (typeof id !== "string" || typeof imageUrl !== "string") {
      return null;
    }
    parsed.push({ id, imageUrl });
  }
  return parsed;
}

/**
 * Renderable MATCHING payload: the left prompts and the SHUFFLED pool of right
 * choices, WITHOUT the correct left→right mapping. It reads only the KEYS and
 * VALUES of `correctPairs` (the identifiers the student must line up) — never the
 * pairing between them — so the answer key stays server-only. Returns null for
 * any other definition shape.
 */
function publicMatching(definition: unknown): PublicMatching | null {
  const record = asRecord(definition);
  const pairs = asRecord(record?.["correctPairs"]);
  if (!pairs) {
    return null;
  }
  const leftIds = Object.keys(pairs);
  const rightValues = Object.values(pairs);
  if (leftIds.length === 0 || !rightValues.every((v): v is string => typeof v === "string")) {
    return null;
  }
  // Distinct right choices, scrambled so column position leaks nothing.
  const rightIds = shuffle([...new Set(rightValues)]);
  return { leftIds, rightIds };
}

/**
 * Renderable ORDERING items: the set of item ids the student must arrange,
 * returned in a SHUFFLED order. The correct order (the answer key) is never
 * exposed — scrambling guarantees the presented order carries no information.
 * Returns null for any other definition shape.
 */
function publicOrderingItems(definition: unknown): readonly string[] | null {
  const record = asRecord(definition);
  const correctOrder = record?.["correctOrder"];
  return isStringArray(correctOrder) ? shuffle(correctOrder) : null;
}

/**
 * Renderable RATING bounds. RATING is UNGRADED (there is no correct value), so
 * exposing min/max leaks no answer key — it is simply the scale to render.
 * Returns null for any other definition shape.
 */
function publicRating(definition: unknown): PublicRating | null {
  const record = asRecord(definition);
  const min = record?.["min"];
  const max = record?.["max"];
  if (typeof min !== "number" || typeof max !== "number") {
    return null;
  }
  return { max, min };
}

/**
 * Resolves the per-question countdown for a live round. We deliberately REUSE
 * the Phase 6 quiz "time limit" setting (`Quiz.timeLimitSeconds`) rather than
 * adding a new schema column: in a live game it is applied per question. When
 * the quiz sets no limit we fall back to {@link DEFAULT_QUESTION_SECONDS}. A
 * non-positive value is treated as unset. The value is only advisory to the
 * client; the server clock remains the sole timing authority.
 */
export function resolveQuestionTimeLimit(quizTimeLimitSeconds: number | null | undefined): number {
  return typeof quizTimeLimitSeconds === "number" && quizTimeLimitSeconds > 0
    ? quizTimeLimitSeconds
    : DEFAULT_QUESTION_SECONDS;
}

/**
 * Maps raw quiz questions into student-safe {@link LiveQuestion}s. This is the
 * SOLE path by which a question definition reaches a live player: it copies the
 * full `definition` for SERVER-ONLY scoring but derives only renderable, key-free
 * projections per type. Every question inherits `quizTimeLimitSeconds` (the
 * Phase 6 quiz setting) as its per-question countdown, falling back to the
 * default when unset.
 */
export function toLiveQuestions(
  questions: readonly RawQuizQuestion[],
  quizTimeLimitSeconds: number | null | undefined,
): LiveQuestion[] {
  const timeLimitSeconds = resolveQuestionTimeLimit(quizTimeLimitSeconds);
  return questions.map((question) => ({
    definition: question.definition,
    id: question.id,
    imageOptions: question.type === "IMAGE_CHOICE" ? publicImageOptions(question.definition) : null,
    matching: question.type === "MATCHING" ? publicMatching(question.definition) : null,
    options: publicOptions(question.definition),
    orderingItems: question.type === "ORDERING" ? publicOrderingItems(question.definition) : null,
    points: question.points,
    prompt: question.prompt,
    rating: question.type === "RATING" ? publicRating(question.definition) : null,
    timeLimitSeconds,
    type: question.type,
  }));
}

/**
 * The default database-backed repository. Requires @belajargratis/database to be
 * configured (DATABASE_URL). Never used by the automated tests, which inject an
 * in-memory fake instead.
 */
export const databaseRepository: LiveQuizRepository = {
  async loadQuizForHost(quizId, hostId) {
    const quiz = await getDatabase().quiz.findUnique({
      select: {
        id: true,
        questions: {
          orderBy: { position: "asc" },
          select: { definition: true, id: true, points: true, prompt: true, type: true },
        },
        showCorrectAnswer: true,
        teacherId: true,
        timeLimitSeconds: true,
        title: true,
      },
      where: { id: quizId },
    });

    // Ownership is enforced HERE (not by role alone): a teacher may only host a
    // quiz they authored. This is the `live-quiz:host:own` ownership check.
    if (!quiz || quiz.teacherId !== hostId || quiz.questions.length === 0) {
      return null;
    }

    return {
      questions: toLiveQuestions(quiz.questions, quiz.timeLimitSeconds),
      revealAnswers: quiz.showCorrectAnswer,
      title: quiz.title,
    };
  },

  async persistFinalResults(input) {
    await getDatabase().liveQuizSession.create({
      data: {
        endedAt: input.endedAt,
        hostId: input.hostId,
        participants: {
          // Live-quiz players join ANONYMOUSLY (PIN + nickname, no platform
          // token), so there is no authenticated user to link: `userId` is
          // intentionally null. The schema keeps `userId` optional (SetNull) so a
          // future authenticated-join mode can populate it without a migration.
          create: input.results.summaries.map((summary) => ({
            finalRank: summary.rank,
            finalScore: summary.score,
            nickname: summary.nickname,
            userId: null,
          })),
        },
        pin: input.pin,
        quizId: input.quizId,
        startedAt: input.startedAt,
        status: "FINISHED",
      },
    });
  },
};
