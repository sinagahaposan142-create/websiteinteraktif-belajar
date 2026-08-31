/**
 * Runtime validation of untrusted client command payloads.
 *
 * Socket.IO gives us statically-typed payloads for DX, but the data arrives from
 * the network and cannot be trusted. Every command handler validates its payload
 * through these guards before touching the session state machine.
 */
import type {
  HostCreatePayload,
  HostRejoinPayload,
  PlayerAnswerPayload,
  PlayerJoinPayload,
  PlayerRejoinPayload,
} from "@belajargratis/live-quiz";

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

export function parseHostCreate(payload: unknown): HostCreatePayload | null {
  if (!isObject(payload)) {
    return null;
  }
  if (!isNonEmptyString(payload["quizId"]) || !isNonEmptyString(payload["token"])) {
    return null;
  }
  return { quizId: payload["quizId"], token: payload["token"] };
}

export function parseHostRejoin(payload: unknown): HostRejoinPayload | null {
  if (!isObject(payload)) {
    return null;
  }
  if (!isNonEmptyString(payload["pin"]) || !isNonEmptyString(payload["token"])) {
    return null;
  }
  return { pin: payload["pin"], token: payload["token"] };
}

export function parsePlayerJoin(payload: unknown): PlayerJoinPayload | null {
  if (!isObject(payload)) {
    return null;
  }
  if (!isNonEmptyString(payload["pin"]) || typeof payload["nickname"] !== "string") {
    return null;
  }
  return { nickname: payload["nickname"], pin: payload["pin"] };
}

export function parsePlayerRejoin(payload: unknown): PlayerRejoinPayload | null {
  if (!isObject(payload)) {
    return null;
  }
  if (!isNonEmptyString(payload["pin"]) || !isNonEmptyString(payload["rejoinToken"])) {
    return null;
  }
  return { pin: payload["pin"], rejoinToken: payload["rejoinToken"] };
}

export function parsePlayerAnswer(payload: unknown): PlayerAnswerPayload | null {
  if (!isObject(payload)) {
    return null;
  }
  if (!isNonEmptyString(payload["questionId"])) {
    return null;
  }
  // `answer` is deliberately unknown — its shape depends on the question type and
  // is validated by the scoring engine, never trusted as a score.
  return { answer: payload["answer"], questionId: payload["questionId"] };
}
