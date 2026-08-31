export { databaseResolveHost, type HostIdentity, type ResolveHost } from "./auth";
export { loadRealtimeConfig, resolveCorsOrigin, type RealtimeConfig } from "./config";
export {
  databaseRepository,
  DEFAULT_QUESTION_SECONDS,
  resolveQuestionTimeLimit,
  toLiveQuestions,
  type LiveQuizRepository,
  type LoadedQuiz,
  type PersistFinalResultsInput,
  type RawQuizQuestion,
} from "./repository";
export {
  createRealtimeServer,
  type RealtimeServer,
  type RealtimeServerDependencies,
} from "./server";
export { SessionManager, type ManagedSession } from "./session-manager";
export type {
  Ack,
  AckResponse,
  ClientToServerEvents,
  HostCreateResult,
  PlayerAnswerResult,
  PlayerJoinResult,
  ServerToClientEvents,
  SocketData,
} from "./protocol";
