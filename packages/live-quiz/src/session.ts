/**
 * The live-session state machine — the heart of the live quiz.
 *
 * It is PURE: no Socket.IO, no Prisma, no timers. Time comes exclusively from an
 * injected {@link Clock}, so the server-authoritative deadline logic is fully
 * deterministic and unit-testable without real sleeps. The Socket.IO adapter in
 * apps/realtime drives this class (broadcasting its return values) and schedules
 * the real wall-clock timer that calls {@link LiveSession.endQuestion} at the
 * deadline — but the *authority* over whether an answer is on time lives here,
 * measured against the same server clock, never against client-sent timing.
 *
 * Reconnect: every player gets a stable `rejoinToken` at join. A dropped socket
 * marks the player disconnected but PRESERVES their score and their recorded
 * answer for the current question. Reconnecting with the token restores the
 * player's full view (phase, current question, deadline, whether they already
 * answered, and the leaderboard) — an already-submitted answer is never lost and
 * a second submit after reconnect is idempotent.
 */
import type { Clock } from "./clock";
import { LiveQuizError } from "./errors";
import { buildLeaderboard, buildPodium } from "./leaderboard";
import { scoreLiveAnswer, type LiveScoreOptions } from "./scoring";
import type {
  FinalResults,
  LeaderboardEntry,
  LiveQuestion,
  LiveSessionPhase,
  PlayerAnswerOutcome,
  PlayerResultSummary,
  PlayerView,
  PublicQuestion,
  PublicQuestionResult,
} from "./types";

const MAX_NICKNAME_LENGTH = 20;

interface RecordedAnswer {
  readonly correct: boolean;
  readonly pointsAwarded: number;
  readonly responseMs: number;
}

interface PlayerState {
  readonly answers: Map<string, RecordedAnswer>;
  connected: boolean;
  readonly id: string;
  readonly joinedAt: number;
  readonly nickname: string;
  readonly rejoinToken: string;
  score: number;
}

export interface LiveSessionOptions {
  readonly clock: Clock;
  /** Optional deterministic id factory (tests); defaults to crypto.randomUUID. */
  readonly generateId?: () => string;
  readonly hostId: string;
  readonly id: string;
  readonly pin: string;
  readonly questions: readonly LiveQuestion[];
  readonly quizId: string;
  readonly quizTitle: string;
  /** Whether QUESTION_ENDED reveals the correct answer to players. Default true. */
  readonly revealAnswers?: boolean;
  readonly scoring?: LiveScoreOptions;
}

export interface JoinResult {
  readonly playerCount: number;
  readonly playerId: string;
  readonly rejoinToken: string;
}

export interface SubmitResult {
  readonly alreadyAnswered: boolean;
  readonly answeredCount: number;
  readonly outcome: PlayerAnswerOutcome;
  readonly totalPlayers: number;
}

export interface QuestionOpen {
  readonly deadline: number;
  readonly question: PublicQuestion;
  readonly startedAt: number;
}

export interface QuestionClose {
  readonly leaderboard: readonly LeaderboardEntry[];
  readonly result: PublicQuestionResult;
}

function defaultGenerateId(): string {
  return globalThis.crypto.randomUUID();
}

export class LiveSession {
  private readonly clock: Clock;
  private readonly generateId: () => string;
  private readonly players = new Map<string, PlayerState>();
  private readonly rejoinIndex = new Map<string, string>();
  private readonly revealAnswers: boolean;
  private readonly scoringOptions: LiveScoreOptions;

  private currentIndex = -1;
  private phase: LiveSessionPhase = "lobby";
  private questionDeadline: number | null = null;
  private questionStartedAt: number | null = null;

  readonly hostId: string;
  readonly id: string;
  readonly pin: string;
  readonly questions: readonly LiveQuestion[];
  readonly quizId: string;
  readonly quizTitle: string;

  constructor(options: LiveSessionOptions) {
    this.clock = options.clock;
    this.generateId = options.generateId ?? defaultGenerateId;
    this.hostId = options.hostId;
    this.id = options.id;
    this.pin = options.pin;
    this.questions = options.questions;
    this.quizId = options.quizId;
    this.quizTitle = options.quizTitle;
    this.revealAnswers = options.revealAnswers ?? true;
    this.scoringOptions = options.scoring ?? {};
  }

  // --- Introspection ----------------------------------------------------

  getPhase(): LiveSessionPhase {
    return this.phase;
  }

  getQuestionCount(): number {
    return this.questions.length;
  }

  /** Count of players still connected (used for lobby + answer progress). */
  getConnectedCount(): number {
    let count = 0;
    for (const player of this.players.values()) {
      if (player.connected) {
        count += 1;
      }
    }
    return count;
  }

  hasNextQuestion(): boolean {
    return this.currentIndex + 1 < this.questions.length;
  }

  getCurrentDeadline(): number | null {
    return this.questionDeadline;
  }

  // --- Lobby ------------------------------------------------------------

  /**
   * Adds an anonymous player identified only by a nickname. Allowed solely in
   * the lobby; joining after the game starts is rejected. Returns the assigned
   * player id and the stable rejoin token used to recover the session later.
   */
  addPlayer(rawNickname: string): JoinResult {
    if (this.phase !== "lobby") {
      throw new LiveQuizError("INVALID_STATE", "The game has already started.");
    }
    const nickname = typeof rawNickname === "string" ? rawNickname.trim() : "";
    if (nickname.length === 0 || nickname.length > MAX_NICKNAME_LENGTH) {
      throw new LiveQuizError(
        "INVALID_NICKNAME",
        `Nickname must be between 1 and ${MAX_NICKNAME_LENGTH} characters.`,
      );
    }
    for (const player of this.players.values()) {
      if (player.connected && player.nickname.toLowerCase() === nickname.toLowerCase()) {
        throw new LiveQuizError("DUPLICATE_NICKNAME", "That nickname is already taken.");
      }
    }

    const id = this.generateId();
    const rejoinToken = this.generateId();
    this.players.set(id, {
      answers: new Map(),
      connected: true,
      id,
      joinedAt: this.clock.now(),
      nickname,
      rejoinToken,
      score: 0,
    });
    this.rejoinIndex.set(rejoinToken, id);

    return { playerCount: this.getConnectedCount(), playerId: id, rejoinToken };
  }

  /**
   * Marks a player disconnected (socket dropped). Their score + answers are
   * PRESERVED so they can rejoin. Returns null if the player is unknown.
   */
  disconnectPlayer(playerId: string): { nickname: string; playerCount: number } | null {
    const player = this.players.get(playerId);
    if (!player) {
      return null;
    }
    player.connected = false;
    return { nickname: player.nickname, playerCount: this.getConnectedCount() };
  }

  /**
   * Restores a disconnected (or still-connected) player from their rejoin token
   * and returns the full view needed to repaint their screen. Never discards a
   * previously submitted answer.
   */
  reconnect(rejoinToken: string): PlayerView {
    const playerId = this.rejoinIndex.get(rejoinToken);
    const player = playerId ? this.players.get(playerId) : undefined;
    if (!player) {
      throw new LiveQuizError("NOT_FOUND", "Unknown rejoin token.");
    }
    player.connected = true;
    return this.getPlayerView(player.id);
  }

  getPlayerView(playerId: string): PlayerView {
    const player = this.players.get(playerId);
    if (!player) {
      throw new LiveQuizError("NOT_FOUND", "Unknown player.");
    }
    const question =
      this.phase === "asking" && this.currentIndex >= 0
        ? this.toPublicQuestion(this.currentIndex)
        : null;
    const currentQuestionId = question?.id ?? null;
    return {
      leaderboard: this.getLeaderboard(),
      phase: this.phase,
      playerId: player.id,
      question,
      questionDeadline: this.phase === "asking" ? this.questionDeadline : null,
      score: player.score,
      submittedCurrentQuestion: currentQuestionId !== null && player.answers.has(currentQuestionId),
    };
  }

  // --- Game flow --------------------------------------------------------

  /** Host starts the game: lobby -> ready. Requires at least one question. */
  start(): { questionCount: number } {
    if (this.phase !== "lobby") {
      throw new LiveQuizError("INVALID_STATE", "The game is not in the lobby.");
    }
    if (this.questions.length === 0) {
      throw new LiveQuizError("NO_QUESTIONS", "The quiz has no questions.");
    }
    this.phase = "reviewing";
    this.currentIndex = -1;
    return { questionCount: this.questions.length };
  }

  /**
   * Host opens the next question. Records the server-owned start time + deadline
   * from the injected clock. Clients receive the deadline only to render a
   * countdown — the server alone decides lateness.
   */
  nextQuestion(): QuestionOpen {
    if (this.phase !== "reviewing") {
      throw new LiveQuizError("INVALID_STATE", "Cannot open a question right now.");
    }
    if (!this.hasNextQuestion()) {
      throw new LiveQuizError("NO_QUESTIONS", "There are no more questions.");
    }
    this.currentIndex += 1;
    const question = this.questions[this.currentIndex];
    if (!question) {
      throw new LiveQuizError("NO_QUESTIONS", "There are no more questions.");
    }
    const startedAt = this.clock.now();
    const deadline = startedAt + question.timeLimitSeconds * 1000;
    this.phase = "asking";
    this.questionStartedAt = startedAt;
    this.questionDeadline = deadline;
    return { deadline, question: this.toPublicQuestion(this.currentIndex), startedAt };
  }

  /**
   * Records a player's answer. The submit is rejected when the question is not
   * open, the id is stale, or the SERVER clock is already past the deadline
   * (late answers score nothing — they are rejected outright). A repeat submit
   * for the same question is idempotent: the originally recorded answer stands.
   */
  submitAnswer(playerId: string, questionId: string, rawAnswer: unknown): SubmitResult {
    if (this.phase !== "asking" || this.currentIndex < 0) {
      throw new LiveQuizError("INVALID_STATE", "No question is currently open.");
    }
    const player = this.players.get(playerId);
    if (!player) {
      throw new LiveQuizError("NOT_FOUND", "Unknown player.");
    }
    const question = this.questions[this.currentIndex];
    if (!question || question.id !== questionId) {
      throw new LiveQuizError("INVALID_STATE", "That question is not currently open.");
    }

    const existing = player.answers.get(questionId);
    if (existing) {
      return {
        alreadyAnswered: true,
        answeredCount: this.countAnswersFor(questionId),
        outcome: {
          correct: existing.correct,
          pointsAwarded: existing.pointsAwarded,
          questionId,
          totalScore: player.score,
        },
        totalPlayers: this.getConnectedCount(),
      };
    }

    const now = this.clock.now();
    if (this.questionDeadline !== null && now > this.questionDeadline) {
      throw new LiveQuizError("DEADLINE_PASSED", "The time for this question has passed.");
    }

    const elapsedMs = this.questionStartedAt !== null ? now - this.questionStartedAt : 0;
    const score = scoreLiveAnswer(question, rawAnswer, elapsedMs, this.scoringOptions);
    player.answers.set(questionId, {
      correct: score.correct,
      pointsAwarded: score.pointsAwarded,
      responseMs: elapsedMs,
    });
    player.score += score.pointsAwarded;

    return {
      alreadyAnswered: false,
      answeredCount: this.countAnswersFor(questionId),
      outcome: {
        correct: score.correct,
        pointsAwarded: score.pointsAwarded,
        questionId,
        totalScore: player.score,
      },
      totalPlayers: this.getConnectedCount(),
    };
  }

  /** True when every currently-connected player has answered the open question. */
  allConnectedAnswered(): boolean {
    if (this.phase !== "asking" || this.currentIndex < 0) {
      return false;
    }
    const question = this.questions[this.currentIndex];
    if (!question) {
      return false;
    }
    let connected = 0;
    let answered = 0;
    for (const player of this.players.values()) {
      if (!player.connected) {
        continue;
      }
      connected += 1;
      if (player.answers.has(question.id)) {
        answered += 1;
      }
    }
    return connected > 0 && answered >= connected;
  }

  /**
   * Closes the open question: transitions to review, reveals the correct answer
   * only when the session permits it, and returns the refreshed leaderboard.
   */
  endQuestion(): QuestionClose {
    if (this.phase !== "asking" || this.currentIndex < 0) {
      throw new LiveQuizError("INVALID_STATE", "No question is currently open.");
    }
    const question = this.questions[this.currentIndex];
    if (!question) {
      throw new LiveQuizError("INVALID_STATE", "No question is currently open.");
    }
    const result: PublicQuestionResult = {
      answeredCount: this.countAnswersFor(question.id),
      correctAnswer: this.revealAnswers ? question.definition : null,
      index: this.currentIndex,
      questionId: question.id,
      total: this.questions.length,
    };
    this.phase = "reviewing";
    this.questionDeadline = null;
    this.questionStartedAt = null;
    return { leaderboard: this.getLeaderboard(), result };
  }

  /**
   * Ends the whole session and computes the final scoreboard: leaderboard,
   * top-3 podium, and a per-player summary (score, rank, correct count, average
   * response time). If a question is still open it is closed first.
   */
  finish(): FinalResults {
    if (this.phase === "asking") {
      this.endQuestion();
    }
    this.phase = "finished";
    this.questionDeadline = null;
    this.questionStartedAt = null;

    const leaderboard = this.getLeaderboard();
    const rankById = new Map(leaderboard.map((entry) => [entry.playerId, entry.rank]));
    const summaries: PlayerResultSummary[] = [];

    for (const player of this.players.values()) {
      let correctCount = 0;
      let totalResponseMs = 0;
      let answeredCount = 0;
      for (const answer of player.answers.values()) {
        answeredCount += 1;
        totalResponseMs += answer.responseMs;
        if (answer.correct) {
          correctCount += 1;
        }
      }
      summaries.push({
        averageResponseMs: answeredCount > 0 ? Math.round(totalResponseMs / answeredCount) : null,
        correctCount,
        nickname: player.nickname,
        playerId: player.id,
        rank: rankById.get(player.id) ?? leaderboard.length,
        score: player.score,
      });
    }
    summaries.sort((a, b) => a.rank - b.rank);

    return {
      leaderboard,
      playerCount: this.players.size,
      podium: buildPodium(leaderboard),
      questionCount: this.questions.length,
      sessionId: this.id,
      summaries,
    };
  }

  getLeaderboard(): LeaderboardEntry[] {
    return buildLeaderboard(
      [...this.players.values()].map((player) => ({
        nickname: player.nickname,
        playerId: player.id,
        score: player.score,
      })),
    );
  }

  // --- Internals --------------------------------------------------------

  private countAnswersFor(questionId: string): number {
    let count = 0;
    for (const player of this.players.values()) {
      if (player.answers.has(questionId)) {
        count += 1;
      }
    }
    return count;
  }

  private toPublicQuestion(index: number): PublicQuestion {
    const question = this.questions[index];
    if (!question) {
      throw new LiveQuizError("NO_QUESTIONS", "Question index out of range.");
    }
    return {
      id: question.id,
      imageOptions: question.imageOptions,
      index,
      matching: question.matching ?? null,
      options: question.options,
      orderingItems: question.orderingItems ?? null,
      points: question.points,
      prompt: question.prompt,
      rating: question.rating ?? null,
      timeLimitSeconds: question.timeLimitSeconds,
      total: this.questions.length,
      type: question.type,
    };
  }
}
