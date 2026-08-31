/**
 * Framework-agnostic error type raised by the quiz engine.
 *
 * The engine intentionally does NOT depend on @belajargratis/utils AppError so
 * it stays pure and portable. The server service layer (FEAT-003) is expected
 * to catch EngineError and map it onto AppError (e.g. VALIDATION_ERROR / 422)
 * when surfacing engine failures through the HTTP API.
 */
export type EngineErrorCode = "INVALID_ANSWER" | "INVALID_AUTHORING" | "UNKNOWN_QUESTION_TYPE";

export class EngineError extends Error {
  readonly code: EngineErrorCode;

  constructor(code: EngineErrorCode, message: string, options?: { cause?: unknown }) {
    super(message, options);
    this.name = "EngineError";
    this.code = code;
  }
}
