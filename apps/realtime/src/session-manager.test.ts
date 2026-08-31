import { ManualClock, type LiveQuestion } from "@belajargratis/live-quiz";
import { describe, expect, it } from "vitest";

import { SessionManager } from "./session-manager";

function questions(): LiveQuestion[] {
  return [
    {
      definition: { correctOptionId: "b", optionIds: ["a", "b"], points: 100 },
      id: "q1",
      imageOptions: null,
      options: ["a", "b"],
      points: 100,
      prompt: "?",
      timeLimitSeconds: 20,
      type: "MULTIPLE_CHOICE",
    },
  ];
}

function newSession(manager: SessionManager) {
  return manager.create({
    hostId: "teacher-1",
    questions: questions(),
    quizId: "quiz-1",
    quizTitle: "Demo",
    revealAnswers: true,
  });
}

describe("SessionManager.sweep — abandoned session TTL cleanup (issue 2)", () => {
  it("reclaims a session whose host has been gone past the grace window and clears its timer", () => {
    const clock = new ManualClock(0);
    const manager = new SessionManager({
      clock,
      hostGraceMs: 1_000,
      idleTimeoutMs: 1_000_000,
      pinLength: 6,
    });
    const managed = newSession(manager);
    manager.bindHost(managed, "sock-1");
    // Arm a deadline timer to prove the sweeper clears it.
    managed.timer = setTimeout(() => undefined, 1_000_000);
    managed.timer.unref?.();

    // Host drops; the game is NOT immediately destroyed.
    clock.advance(1);
    manager.markHostDisconnected(managed, "sock-1");
    clock.advance(500);
    expect(manager.sweep()).toHaveLength(0);
    expect(manager.has(managed.session.pin)).toBe(true);

    // Past the grace window the abandoned session is reclaimed and its timer cleared.
    clock.advance(600);
    const reclaimed = manager.sweep();
    expect(reclaimed).toHaveLength(1);
    expect(manager.has(managed.session.pin)).toBe(false);
    expect(managed.timer).toBeNull();
  });

  it("reclaims a never-used lobby once it is idle past the timeout", () => {
    const clock = new ManualClock(0);
    const manager = new SessionManager({
      clock,
      hostGraceMs: 1_000_000,
      idleTimeoutMs: 5_000,
      pinLength: 6,
    });
    const managed = newSession(manager);
    manager.bindHost(managed, "sock-1");

    clock.advance(4_999);
    expect(manager.sweep()).toHaveLength(0);
    clock.advance(2);
    expect(manager.sweep()).toHaveLength(1);
    expect(manager.has(managed.session.pin)).toBe(false);
  });

  it("keeps a session alive while activity keeps being recorded", () => {
    const clock = new ManualClock(0);
    const manager = new SessionManager({
      clock,
      hostGraceMs: 1_000_000,
      idleTimeoutMs: 5_000,
      pinLength: 6,
    });
    const managed = newSession(manager);
    manager.bindHost(managed, "sock-1");

    clock.advance(4_000);
    manager.touch(managed);
    clock.advance(4_000);
    // 8s elapsed since creation, but only 4s since the last activity.
    expect(manager.sweep()).toHaveLength(0);
    expect(manager.has(managed.session.pin)).toBe(true);
  });

  it("does not reclaim a session whose host is still connected and active", () => {
    const clock = new ManualClock(0);
    const manager = new SessionManager({
      clock,
      hostGraceMs: 1_000,
      idleTimeoutMs: 1_000_000,
      pinLength: 6,
    });
    const managed = newSession(manager);
    manager.bindHost(managed, "sock-1");
    clock.advance(10_000);
    expect(manager.sweep()).toHaveLength(0);
    expect(manager.has(managed.session.pin)).toBe(true);
  });
});
