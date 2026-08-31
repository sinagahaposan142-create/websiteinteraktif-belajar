export type AiErrorCode =
  "PROVIDER_UNAVAILABLE" | "PROVIDER_TIMEOUT" | "INVALID_AI_OUTPUT" | "RATE_LIMITED";

/**
 * Framework-agnostic error for the AI layer. The application layer maps these to
 * transport-level AppErrors (e.g. RATE_LIMITED -> 429, PROVIDER_* -> 503,
 * INVALID_AI_OUTPUT -> 502) so no HTTP/Prisma concern leaks into the package.
 */
export class AiError extends Error {
  readonly code: AiErrorCode;
  /** Optional seconds a caller should wait before retrying (for RATE_LIMITED). */
  readonly retryAfterSeconds?: number;

  constructor(code: AiErrorCode, message: string, retryAfterSeconds?: number) {
    super(message);
    this.name = "AiError";
    this.code = code;
    if (retryAfterSeconds !== undefined) {
      this.retryAfterSeconds = retryAfterSeconds;
    }
  }
}
