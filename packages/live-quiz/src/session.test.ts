import { beforeEach, describe, expect, it } from "vitest";

import { ManualClock } from "./clock";
import { LiveQuizError } from "./errors";
import { LiveSession } from "./session";
import type { LiveQuestion } from "./types";

function questions(): LiveQuestion[] {
  return [
    {
      definition: { correctOptionId: "b", optionIds: ["a", "b", "c"], points: 100 },
      id: "q1",
      imageOptions: null,
      options: ["a", "b", "c"],
      points: 100,
      prompt: "Q1",
      timeLimitSeconds: 20,
      type: "MULTIPLE_CHOICE",
    },
    {
      definition: { correctValue: true, points: 100 },
      id: "q2",
      imageOptions: null,
      options: null,
      points: 100,
      prompt: "Q2",
      timeLimitSeconds: 20,
      type: "TRUE_FALSE",
    },
  ];
}

function makeSession(clock: ManualClock): LiveSession {
  let counter = 0;
  return new LiveSession({
    clock,
    generateId: () => `id-${(counter += 1)}`,
    hostId: "teacher-1",
    id: "session-1",
    pin: "123456",
    questions: questions(),
    quizId: "quiz-1",
    quizTitle: "Demo Quiz",
    scoring: { speedBonus: false },
  });
}

describe("LiveSession lobby + join (multiple students)", () => {
  let clock: ManualClock;
  let session: LiveSession;

  beforeEach(() => {
    clock = new ManualClock(1000);
    session = makeSession(clock);
  });

  it("lets multiple students join the lobby and counts them", () => {
    const a = session.addPlayer("Ana");
    const b = session.addPlayer("Budi");
    expect(a.playerId).not.toBe(b.playerId);
    expect(a.rejoinToken).toBeTruthy();
    expect(session.getConnectedCount()).toBe(2);
  });

  it("rejects a blank or overly long nickname", () => {
    expect(() => session.addPlayer("   ")).toThrow(LiveQuizError);
    expect(() => session.addPlayer("x".repeat(21))).toThrow(LiveQuizError);
  });

  it("rejects a duplicate nickname", () => {
    session.addPlayer("Ana");
    expect(() => session.addPlayer("ana")).toThrow(/already taken/i);
  });

  it("rejects joining after the game has started", () => {
    session.start();
    expect(() => session.addPlayer("Late")).toThrow(/already started/i);
  });
});

describe("LiveSession question broadcast is student-safe", () => {
  it("never exposes the definition / answer key in the public question", () => {
    const clock = new ManualClock(0);
    const session = makeSession(clock);
    session.addPlayer("Ana");
    session.start();
    const open = session.nextQuestion();
    expect(open.question).not.toHaveProperty("definition");
    expect(open.question.options).toEqual(["a", "b", "c"]);
    expect(open.deadline).toBe(open.startedAt + 20_000);
    expect(JSON.stringify(open.question)).not.toContain("correctOptionId");
  });
});

describe("LiveSession answer submission + server-authoritative timing", () => {
  let clock: ManualClock;
  let session: LiveSession;
  let ana: string;

  beforeEach(() => {
    clock = new ManualClock(0);
    session = makeSession(clock);
    ana = session.addPlayer("Ana").playerId;
    session.addPlayer("Budi");
    session.start();
  });

  it("accepts an on-time correct answer and scores it server-side", () => {
    session.nextQuestion();
    clock.advance(3_000);
    const result = session.submitAnswer(ana, "q1", { selectedOptionId: "b" });
    expect(result.outcome.correct).toBe(true);
    expect(result.outcome.pointsAwarded).toBe(100);
    expect(result.answeredCount).toBe(1);
    expect(result.totalPlayers).toBe(2);
  });

  it("rejects an answer submitted after the server deadline (scores nothing)", () => {
    session.nextQuestion();
    clock.advance(20_001); // past the 20s deadline
    expect(() => session.submitAnswer(ana, "q1", { selectedOptionId: "b" })).toThrow(
      /time for this question has passed/i,
    );
    // The rejected late answer earned no points.
    expect(session.getLeaderboard().find((e) => e.playerId === ana)?.score).toBe(0);
  });

  it("ignores a client trying to answer a stale/closed question", () => {
    session.nextQuestion();
    session.endQuestion();
    expect(() => session.submitAnswer(ana, "q1", { selectedOptionId: "b" })).toThrow(LiveQuizError);
  });

  it("is idempotent on a repeat submit — the first answer stands", () => {
    session.nextQuestion();
    clock.advance(1_000);
    const first = session.submitAnswer(ana, "q1", { selectedOptionId: "b" });
    clock.advance(5_000);
    const second = session.submitAnswer(ana, "q1", { selectedOptionId: "a" });
    expect(second.alreadyAnswered).toBe(true);
    expect(second.outcome.pointsAwarded).toBe(first.outcome.pointsAwarded);
    expect(second.outcome.correct).toBe(true);
  });

  it("detects when all connected players have answered", () => {
    const budiView = session.getLeaderboard();
    expect(budiView).toHaveLength(2);
    session.nextQuestion();
    const budiId = session.getLeaderboard().find((e) => e.nickname === "Budi")!.playerId;
    session.submitAnswer(ana, "q1", { selectedOptionId: "b" });
    expect(session.allConnectedAnswered()).toBe(false);
    session.submitAnswer(budiId, "q1", { selectedOptionId: "a" });
    expect(session.allConnectedAnswered()).toBe(true);
  });
});

describe("LiveSession leaderboard updates + reveal", () => {
  it("updates the leaderboard after each question and reveals the answer on end", () => {
    const clock = new ManualClock(0);
    const session = makeSession(clock);
    const ana = session.addPlayer("Ana").playerId;
    const budi = session.addPlayer("Budi").playerId;
    session.start();

    session.nextQuestion();
    session.submitAnswer(ana, "q1", { selectedOptionId: "b" }); // correct: 100
    session.submitAnswer(budi, "q1", { selectedOptionId: "a" }); // wrong: 0
    const close = session.endQuestion();
    expect(close.result.correctAnswer).toMatchObject({ correctOptionId: "b" });
    expect(close.leaderboard[0]).toMatchObject({ nickname: "Ana", rank: 1, score: 100 });
    expect(close.leaderboard[1]).toMatchObject({ nickname: "Budi", rank: 2, score: 0 });
  });

  it("withholds the correct answer when reveal is disabled", () => {
    const clock = new ManualClock(0);
    const session = new LiveSession({
      clock,
      generateId: (() => {
        let n = 0;
        return () => `id-${(n += 1)}`;
      })(),
      hostId: "t",
      id: "s",
      pin: "000000",
      questions: questions(),
      quizId: "quiz-1",
      quizTitle: "No reveal",
      revealAnswers: false,
    });
    session.addPlayer("Ana");
    session.start();
    session.nextQuestion();
    const close = session.endQuestion();
    expect(close.result.correctAnswer).toBeNull();
  });
});

describe("LiveSession finish (final score, ranking, podium, summary)", () => {
  it("produces final ranking, a top-3 podium, and per-player summaries", () => {
    const clock = new ManualClock(0);
    let counter = 0;
    const session = new LiveSession({
      clock,
      generateId: () => `id-${(counter += 1)}`,
      hostId: "teacher-1",
      id: "session-1",
      pin: "123456",
      questions: questions(),
      quizId: "quiz-1",
      quizTitle: "Demo",
      scoring: { speedBonus: false },
    });
    const ana = session.addPlayer("Ana").playerId;
    const budi = session.addPlayer("Budi").playerId;
    const cici = session.addPlayer("Cici").playerId;
    const dedi = session.addPlayer("Dedi").playerId;
    session.start();

    // Q1
    session.nextQuestion();
    session.submitAnswer(ana, "q1", { selectedOptionId: "b" }); // 100
    session.submitAnswer(budi, "q1", { selectedOptionId: "b" }); // 100
    session.submitAnswer(cici, "q1", { selectedOptionId: "a" }); // 0
    session.endQuestion();
    // Q2
    session.nextQuestion();
    session.submitAnswer(ana, "q2", { value: true }); // 100 -> 200
    session.submitAnswer(cici, "q2", { value: true }); // 100 -> 100
    session.endQuestion();

    const results = session.finish();
    expect(results.leaderboard[0]).toMatchObject({ nickname: "Ana", rank: 1, score: 200 });
    expect(results.podium).toHaveLength(3);
    expect(results.podium[0]?.playerId).toBe(ana);
    expect(results.playerCount).toBe(4);
    expect(results.questionCount).toBe(2);

    const anaSummary = results.summaries.find((s) => s.playerId === ana);
    expect(anaSummary?.correctCount).toBe(2);
    expect(anaSummary?.rank).toBe(1);
    const dediSummary = results.summaries.find((s) => s.playerId === dedi);
    expect(dediSummary?.correctCount).toBe(0);
    expect(dediSummary?.averageResponseMs).toBeNull();
  });
});

describe("LiveSession reconnect preserves answer state", () => {
  it("keeps a submitted answer and restores the player's view after reconnect", () => {
    const clock = new ManualClock(0);
    const session = makeSession(clock);
    const join = session.addPlayer("Ana");
    session.addPlayer("Budi");
    session.start();
    session.nextQuestion();

    clock.advance(2_000);
    session.submitAnswer(join.playerId, "q1", { selectedOptionId: "b" });

    // The socket drops.
    const left = session.disconnectPlayer(join.playerId);
    expect(left?.playerCount).toBe(1);

    // The student rejoins with their stable token.
    const view = session.reconnect(join.rejoinToken);
    expect(view.phase).toBe("asking");
    expect(view.question?.id).toBe("q1");
    expect(view.submittedCurrentQuestion).toBe(true);
    expect(view.score).toBe(100);
    expect(session.getConnectedCount()).toBe(2);

    // A re-submit after reconnect does not change or lose the score.
    const resubmit = session.submitAnswer(join.playerId, "q1", { selectedOptionId: "a" });
    expect(resubmit.alreadyAnswered).toBe(true);
    expect(view.score).toBe(100);
  });

  it("rejects an unknown rejoin token", () => {
    const clock = new ManualClock(0);
    const session = makeSession(clock);
    expect(() => session.reconnect("nope")).toThrow(/unknown rejoin token/i);
  });
});
