export type GamificationEngineErrorCode = "UNKNOWN_EVENT_TYPE" | "INVALID_RULE";

/**
 * Error type for the pure engine. Framework-agnostic: the application layer
 * translates these into transport-level {@link AppError}s. Keeping a distinct
 * type keeps the engine free of any HTTP/Prisma coupling.
 */
export class GamificationEngineError extends Error {
  readonly code: GamificationEngineErrorCode;

  constructor(code: GamificationEngineErrorCode, message: string) {
    super(message);
    this.name = "GamificationEngineError";
    this.code = code;
  }
}
