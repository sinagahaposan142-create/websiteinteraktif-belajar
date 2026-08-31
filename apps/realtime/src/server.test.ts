import type { AddressInfo } from "node:net";

import { ManualClock, SystemClock, type Clock, type LiveQuestion } from "@belajargratis/live-quiz";
import { createLogger } from "@belajargratis/logger";
import { io as ioClient, type Socket as ClientSocket } from "socket.io-client";
import { afterEach, describe, expect, it } from "vitest";

import type { HostIdentity, ResolveHost } from "./auth";
import type { LiveQuizRepository, PersistFinalResultsInput } from "./repository";
import { createRealtimeServer, type RealtimeServer } from "./server";

// A silent logger so the test output stays clean.
const silentLogger = createLogger({ ...process.env, LOG_LEVEL: "silent" });

const HOST_TOKEN = "valid-teacher-token";
const HOST: HostIdentity = { role: "TEACHER", userId: "teacher-1" };

function liveQuestions(): LiveQuestion[] {
  return [
    {
      definition: { correctOptionId: "b", optionIds: ["a", "b", "c"], points: 100 },
      id: "q1",
      imageOptions: null,
      options: ["a", "b", "c"],
      points: 100,
      prompt: "Capital of France?",
      timeLimitSeconds: 30,
      type: "MULTIPLE_CHOICE",
    },
    {
      definition: { correctValue: true, points: 100 },
      id: "q2",
      imageOptions: null,
      options: null,
      points: 100,
      prompt: "The sky is blue.",
      timeLimitSeconds: 30,
      type: "TRUE_FALSE",
    },
  ];
}

interface Harness {
  readonly persisted: PersistFinalResultsInput[];
  readonly server: RealtimeServer;
  readonly url: string;
}

function buildRepository(persisted: PersistFinalResultsInput[]): LiveQuizRepository {
  return {
    loadQuizForHost: async (quizId, hostId) => {
      if (quizId !== "quiz-1" || hostId !== HOST.userId) {
        return null;
      }
      return { questions: liveQuestions(), revealAnswers: true, title: "Demo Quiz" };
    },
    persistFinalResults: async (input) => {
      persisted.push(input);
    },
  };
}

const resolveHost: ResolveHost = async (token) => (token === HOST_TOKEN ? HOST : null);

const openHarnesses: Harness[] = [];
const openClients: ClientSocket[] = [];

function startHarness(clock: Clock = new SystemClock()): Harness {
  const persisted: PersistFinalResultsInput[] = [];
  const server = createRealtimeServer({
    clock,
    logger: silentLogger,
    repository: buildRepository(persisted),
    resolveHost,
  });
  server.httpServer.listen(0);
  const address = server.httpServer.address() as AddressInfo;
  const harness: Harness = { persisted, server, url: `http://localhost:${address.port}` };
  openHarnesses.push(harness);
  return harness;
}

function connect(url: string): Promise<ClientSocket> {
  const socket = ioClient(url, { forceNew: true, transports: ["websocket"] });
  openClients.push(socket);
  return new Promise((resolve, reject) => {
    socket.on("connect", () => {
      resolve(socket);
    });
    socket.on("connect_error", reject);
  });
}

function waitFor<T>(socket: ClientSocket, event: string): Promise<T> {
  return new Promise((resolve) => {
    socket.once(event, (payload: T) => {
      resolve(payload);
    });
  });
}

afterEach(async () => {
  for (const socket of openClients.splice(0)) {
    socket.disconnect();
  }
  for (const harness of openHarnesses.splice(0)) {
    await harness.server.close();
  }
});

describe("realtime live quiz — full flow", () => {
  it("runs teacher-create, multi-join, broadcast, answer, leaderboard, finish", async () => {
    const { server, url, persisted } = startHarness();

    // (1) Teacher creates a session and receives a PIN.
    const host = await connect(url);
    const created = await host.emitWithAck("host:create", { quizId: "quiz-1", token: HOST_TOKEN });
    expect(created.ok).toBe(true);
    if (!created.ok) {
      throw new Error("host:create failed");
    }
    const pin = created.data.pin;
    expect(pin).toMatch(/^\d{6}$/);
    expect(created.data.questionCount).toBe(2);

    // (2) Multiple students join the lobby.
    const ana = await connect(url);
    const budi = await connect(url);
    const hostSawAna = waitFor(host, "PLAYER_JOINED");
    const anaJoin = await ana.emitWithAck("player:join", { nickname: "Ana", pin });
    await hostSawAna;
    const budiJoin = await budi.emitWithAck("player:join", { nickname: "Budi", pin });
    expect(anaJoin.ok && budiJoin.ok).toBe(true);
    if (!anaJoin.ok || !budiJoin.ok) {
      throw new Error("join failed");
    }
    expect(budiJoin.data.playerCount).toBe(2);
    expect(server.manager.get(pin)?.session.getConnectedCount()).toBe(2);

    // (3) Host starts the game; players receive SESSION_STARTED.
    const anaStarted = waitFor(ana, "SESSION_STARTED");
    await host.emitWithAck("host:start");
    expect(await anaStarted).toMatchObject({ questionCount: 2 });

    // (3) Question broadcast — students receive a student-SAFE question.
    const anaQuestion = waitFor<{ deadline: number; question: Record<string, unknown> }>(
      ana,
      "QUESTION_STARTED",
    );
    const budiQuestion = waitFor(budi, "QUESTION_STARTED");
    await host.emitWithAck("host:next-question");
    const q = await anaQuestion;
    await budiQuestion;
    expect(q.question["id"]).toBe("q1");
    expect(q.question).not.toHaveProperty("definition");
    expect(JSON.stringify(q.question)).not.toContain("correctOptionId");
    expect(q.deadline).toBeGreaterThan(0);

    // (4)+(5) Answers submitted; when all answer, the question auto-ends and the
    // leaderboard broadcasts. Correct answer is scored server-side.
    const questionEnded = waitFor<{ result: { correctAnswer: unknown } }>(host, "QUESTION_ENDED");
    const leaderboardUpdated = waitFor<{ leaderboard: { nickname: string; score: number }[] }>(
      host,
      "LEADERBOARD_UPDATED",
    );
    const anaAnswer = await ana.emitWithAck("player:answer", {
      answer: { selectedOptionId: "b" },
      questionId: "q1",
    });
    await budi.emitWithAck("player:answer", {
      answer: { selectedOptionId: "a" },
      questionId: "q1",
    });
    expect(anaAnswer.ok).toBe(true);
    if (anaAnswer.ok) {
      expect(anaAnswer.data.outcome.correct).toBe(true);
      expect(anaAnswer.data.outcome.pointsAwarded).toBeGreaterThan(0);
    }
    const ended = await questionEnded;
    expect(ended.result.correctAnswer).toMatchObject({ correctOptionId: "b" });
    const board = await leaderboardUpdated;
    expect(board.leaderboard[0]).toMatchObject({ nickname: "Ana" });
    expect(board.leaderboard[0]?.score).toBeGreaterThan(0);

    // (6) Session finish — final ranking, podium, summaries + persistence.
    const finished = waitFor<{ results: { podium: unknown[]; playerCount: number } }>(
      ana,
      "SESSION_FINISHED",
    );
    const finishAck = await host.emitWithAck("host:finish");
    expect(finishAck.ok).toBe(true);
    const finishedPayload = await finished;
    expect(finishedPayload.results.playerCount).toBe(2);
    expect(finishedPayload.results.podium.length).toBeGreaterThanOrEqual(1);
    expect(persisted).toHaveLength(1);
    expect(persisted[0]?.pin).toBe(pin);
  });
});

describe("realtime live quiz — reconnect", () => {
  it("preserves a submitted answer across a disconnect + rejoin", async () => {
    const { url } = startHarness();
    const host = await connect(url);
    const created = await host.emitWithAck("host:create", { quizId: "quiz-1", token: HOST_TOKEN });
    if (!created.ok) {
      throw new Error("create failed");
    }
    const pin = created.data.pin;

    const ana = await connect(url);
    const anaJoin = await ana.emitWithAck("player:join", { nickname: "Ana", pin });
    const budi = await connect(url);
    await budi.emitWithAck("player:join", { nickname: "Budi", pin });
    if (!anaJoin.ok) {
      throw new Error("join failed");
    }

    await host.emitWithAck("host:start");
    await host.emitWithAck("host:next-question");

    const anaAnswer = await ana.emitWithAck("player:answer", {
      answer: { selectedOptionId: "b" },
      questionId: "q1",
    });
    expect(anaAnswer.ok).toBe(true);

    // Ana drops.
    ana.disconnect();
    await new Promise((resolve) => setTimeout(resolve, 50));

    // Ana rejoins with her token and recovers her view + score.
    const anaAgain = await connect(url);
    const rejoin = await anaAgain.emitWithAck("player:rejoin", {
      pin,
      rejoinToken: anaJoin.data.rejoinToken,
    });
    expect(rejoin.ok).toBe(true);
    if (rejoin.ok) {
      expect(rejoin.data.phase).toBe("asking");
      expect(rejoin.data.submittedCurrentQuestion).toBe(true);
      expect(rejoin.data.score).toBeGreaterThan(0);
      expect(rejoin.data.question?.id).toBe("q1");
    }
  });
});

describe("realtime live quiz — server-authoritative timing", () => {
  it("rejects an answer sent after the server deadline even though the client tried", async () => {
    const clock = new ManualClock(0);
    const { url } = startHarness(clock);
    const host = await connect(url);
    const created = await host.emitWithAck("host:create", { quizId: "quiz-1", token: HOST_TOKEN });
    if (!created.ok) {
      throw new Error("create failed");
    }
    const pin = created.data.pin;
    const ana = await connect(url);
    await ana.emitWithAck("player:join", { nickname: "Ana", pin });
    await host.emitWithAck("host:start");
    await host.emitWithAck("host:next-question");

    // The server clock advances past the 30s deadline; the client answer is late.
    clock.advance(30_001);
    const late = await ana.emitWithAck("player:answer", {
      answer: { selectedOptionId: "b" },
      questionId: "q1",
    });
    expect(late.ok).toBe(false);
    if (!late.ok) {
      expect(late.error.code).toBe("DEADLINE_PASSED");
    }
  });

  it("rejects a host token that is not authorized", async () => {
    const { url } = startHarness();
    const host = await connect(url);
    const created = await host.emitWithAck("host:create", { quizId: "quiz-1", token: "nope" });
    expect(created.ok).toBe(false);
    if (!created.ok) {
      expect(created.error.code).toBe("UNAUTHORIZED");
    }
  });
});

describe("realtime live quiz — dozens of participants", () => {
  it("handles 50 players joining, answering, and being ranked", async () => {
    const { url } = startHarness();
    const host = await connect(url);
    const created = await host.emitWithAck("host:create", { quizId: "quiz-1", token: HOST_TOKEN });
    if (!created.ok) {
      throw new Error("create failed");
    }
    const pin = created.data.pin;

    const playerCount = 50;
    const players = await Promise.all(Array.from({ length: playerCount }, () => connect(url)));
    await Promise.all(
      players.map((socket, index) =>
        socket.emitWithAck("player:join", { nickname: `Player-${index}`, pin }),
      ),
    );
    expect(host.connected).toBe(true);

    await host.emitWithAck("host:start");
    const questionEnded = waitFor(host, "QUESTION_ENDED");
    await host.emitWithAck("host:next-question");

    // Every other player answers correctly; the rest answer wrong.
    await Promise.all(
      players.map((socket, index) =>
        socket.emitWithAck("player:answer", {
          answer: { selectedOptionId: index % 2 === 0 ? "b" : "a" },
          questionId: "q1",
        }),
      ),
    );
    await questionEnded; // auto-ended once all 50 answered

    const finishAck = await host.emitWithAck("host:finish");
    expect(finishAck.ok).toBe(true);
    if (finishAck.ok) {
      expect(finishAck.data.leaderboard).toHaveLength(playerCount);
      expect(finishAck.data.playerCount).toBe(playerCount);
      // The podium holds the top-3 ranks (ties may broaden it, which is honest).
      expect(finishAck.data.podium.length).toBeGreaterThanOrEqual(1);
      expect(finishAck.data.podium.every((entry: { rank: number }) => entry.rank <= 3)).toBe(true);
      // The top scorer must be one of the correct (even-indexed) answerers.
      expect(finishAck.data.leaderboard[0]?.score).toBeGreaterThan(0);
    }
  }, 20_000);
});

// --- Additional coverage for the Phase 7 hardening fixes -------------------

interface CustomOptions {
  readonly clock?: Clock;
  readonly pinLength?: number;
  readonly questions?: LiveQuestion[];
  readonly randomInt?: (max: number) => number;
  readonly repository?: LiveQuizRepository;
  readonly revealAnswers?: boolean;
}

/** Like {@link startHarness} but lets a test inject questions / repo / PIN source. */
function startCustom(options: CustomOptions = {}): Harness {
  const persisted: PersistFinalResultsInput[] = [];
  const questions = options.questions ?? liveQuestions();
  const revealAnswers = options.revealAnswers ?? true;
  const repository: LiveQuizRepository = options.repository ?? {
    loadQuizForHost: async (quizId, hostId) =>
      quizId === "quiz-1" && hostId === HOST.userId
        ? { questions, revealAnswers, title: "Demo Quiz" }
        : null,
    persistFinalResults: async (input) => {
      persisted.push(input);
    },
  };
  const server = createRealtimeServer({
    clock: options.clock ?? new SystemClock(),
    logger: silentLogger,
    pinLength: options.pinLength,
    randomInt: options.randomInt,
    repository,
    resolveHost,
  });
  server.httpServer.listen(0);
  const address = server.httpServer.address() as AddressInfo;
  const harness: Harness = { persisted, server, url: `http://localhost:${address.port}` };
  openHarnesses.push(harness);
  return harness;
}

describe("realtime live quiz — host rejoin (issue 2)", () => {
  it("re-binds a dropped host so they can advance and finish", async () => {
    const { url } = startCustom();
    const host = await connect(url);
    const created = await host.emitWithAck("host:create", { quizId: "quiz-1", token: HOST_TOKEN });
    if (!created.ok) {
      throw new Error("create failed");
    }
    const pin = created.data.pin;
    const ana = await connect(url);
    await ana.emitWithAck("player:join", { nickname: "Ana", pin });
    await host.emitWithAck("host:start");

    // The host socket drops — players keep playing, the game is not destroyed.
    host.disconnect();
    await new Promise((resolve) => setTimeout(resolve, 50));

    // A fresh host socket rejoins with the SAME platform session token.
    const host2 = await connect(url);
    const rejoin = await host2.emitWithAck("host:rejoin", { pin, token: HOST_TOKEN });
    expect(rejoin.ok).toBe(true);
    if (rejoin.ok) {
      expect(rejoin.data.phase).toBe("reviewing");
      expect(rejoin.data.pin).toBe(pin);
      expect(rejoin.data.connectedPlayerCount).toBe(1);
    }

    // Control is restored: the rejoined host can drive the game to completion.
    const next = await host2.emitWithAck("host:next-question");
    expect(next.ok).toBe(true);
    const finish = await host2.emitWithAck("host:finish");
    expect(finish.ok).toBe(true);
  });

  it("rejects a host:rejoin that is not authorized", async () => {
    const { url } = startCustom();
    const host = await connect(url);
    const created = await host.emitWithAck("host:create", { quizId: "quiz-1", token: HOST_TOKEN });
    if (!created.ok) {
      throw new Error("create failed");
    }
    const impostor = await connect(url);
    const bad = await impostor.emitWithAck("host:rejoin", { pin: created.data.pin, token: "nope" });
    expect(bad.ok).toBe(false);
    if (!bad.ok) {
      expect(bad.error.code).toBe("UNAUTHORIZED");
    }
  });
});

describe("realtime live quiz — recycled PIN persistence (issue 1)", () => {
  it("persists a recycled PIN across finished sessions without a unique violation", async () => {
    // A deterministic PIN source recycles the SAME pin for every session.
    const { url, persisted } = startCustom({ pinLength: 6, randomInt: () => 0 });

    async function runToFinish(): Promise<string> {
      const host = await connect(url);
      const created = await host.emitWithAck("host:create", {
        quizId: "quiz-1",
        token: HOST_TOKEN,
      });
      if (!created.ok) {
        throw new Error("create failed");
      }
      const ana = await connect(url);
      await ana.emitWithAck("player:join", { nickname: "Ana", pin: created.data.pin });
      await host.emitWithAck("host:start");
      await host.emitWithAck("host:finish");
      // Let persistence resolve and the finished session be removed from memory.
      await new Promise((resolve) => setTimeout(resolve, 60));
      return created.data.pin;
    }

    const pin1 = await runToFinish();
    const pin2 = await runToFinish();

    expect(pin1).toBe(pin2); // the PIN genuinely recycled
    expect(persisted).toHaveLength(2);
    expect(persisted[0]?.pin).toBe(persisted[1]?.pin);
    // Issue 4: players join anonymously, so persisted participant summaries carry
    // no user identity — the DB mapping writes userId: null for every participant.
    for (const input of persisted) {
      for (const summary of input.results.summaries) {
        expect(summary).not.toHaveProperty("userId");
      }
    }
  });
});

describe("realtime live quiz — persistence failure recovery (issue 1)", () => {
  it("retains the finished session in memory when persistence fails (no silent loss)", async () => {
    const failingRepository: LiveQuizRepository = {
      loadQuizForHost: async (quizId, hostId) =>
        quizId === "quiz-1" && hostId === HOST.userId
          ? { questions: liveQuestions(), revealAnswers: true, title: "Demo Quiz" }
          : null,
      persistFinalResults: async () => {
        throw new Error("database unavailable");
      },
    };
    const { url, server } = startCustom({ repository: failingRepository });
    const host = await connect(url);
    const created = await host.emitWithAck("host:create", { quizId: "quiz-1", token: HOST_TOKEN });
    if (!created.ok) {
      throw new Error("create failed");
    }
    const pin = created.data.pin;
    await host.emitWithAck("host:start");

    // The broadcast + ack still succeed even though persistence will fail.
    const finish = await host.emitWithAck("host:finish");
    expect(finish.ok).toBe(true);
    await new Promise((resolve) => setTimeout(resolve, 60));

    // The session is NOT deleted, so the scoreboard is recoverable / retryable.
    expect(server.manager.has(pin)).toBe(true);
  });
});

describe("realtime live quiz — structured question types (issue 6)", () => {
  it("renders and scores a MATCHING question live without leaking the answer key", async () => {
    const matchingQuestion: LiveQuestion = {
      definition: { correctPairs: { l1: "r1", l2: "r2", l3: "r3" }, points: 30 },
      id: "m1",
      imageOptions: null,
      matching: { leftIds: ["l1", "l2", "l3"], rightIds: ["r3", "r1", "r2"] },
      options: null,
      orderingItems: null,
      points: 30,
      prompt: "Match capitals to countries",
      rating: null,
      timeLimitSeconds: 30,
      type: "MATCHING",
    };
    const { url } = startCustom({ questions: [matchingQuestion] });
    const host = await connect(url);
    const created = await host.emitWithAck("host:create", { quizId: "quiz-1", token: HOST_TOKEN });
    if (!created.ok) {
      throw new Error("create failed");
    }
    const pin = created.data.pin;
    const ana = await connect(url);
    await ana.emitWithAck("player:join", { nickname: "Ana", pin });
    await host.emitWithAck("host:start");

    const anaQuestion = waitFor<{ question: Record<string, unknown> }>(ana, "QUESTION_STARTED");
    await host.emitWithAck("host:next-question");
    const q = await anaQuestion;

    // Student-safe: the matching items render, but the mapping key is withheld.
    expect(q.question["matching"]).toMatchObject({ leftIds: ["l1", "l2", "l3"] });
    expect(q.question).not.toHaveProperty("definition");
    expect(JSON.stringify(q.question)).not.toContain("correctPairs");

    // Scoring still runs server-side via the quiz engine.
    const answer = await ana.emitWithAck("player:answer", {
      answer: { pairs: { l1: "r1", l2: "r2", l3: "r3" } },
      questionId: "m1",
    });
    expect(answer.ok).toBe(true);
    if (answer.ok) {
      expect(answer.data.outcome.correct).toBe(true);
      expect(answer.data.outcome.pointsAwarded).toBeGreaterThan(0);
    }
  });
});

describe("realtime live quiz — quiz-configured time limit (issue 3)", () => {
  it("honors the per-question limit in the server-authoritative deadline", async () => {
    const clock = new ManualClock(1_000);
    const timedQuestion: LiveQuestion = {
      definition: { correctOptionId: "b", optionIds: ["a", "b", "c"], points: 100 },
      id: "q1",
      imageOptions: null,
      options: ["a", "b", "c"],
      points: 100,
      prompt: "Capital of France?",
      timeLimitSeconds: 12,
      type: "MULTIPLE_CHOICE",
    };
    const { url } = startCustom({ clock, questions: [timedQuestion] });
    const host = await connect(url);
    const created = await host.emitWithAck("host:create", { quizId: "quiz-1", token: HOST_TOKEN });
    if (!created.ok) {
      throw new Error("create failed");
    }
    await host.emitWithAck("host:start");
    const next = await host.emitWithAck("host:next-question");
    expect(next.ok).toBe(true);
    if (next.ok) {
      expect(next.data.startedAt).toBe(1_000);
      // deadline = startedAt + configured limit, owned entirely by the server clock.
      expect(next.data.deadline).toBe(1_000 + 12 * 1_000);
      expect(next.data.question.timeLimitSeconds).toBe(12);
    }
  });
});
