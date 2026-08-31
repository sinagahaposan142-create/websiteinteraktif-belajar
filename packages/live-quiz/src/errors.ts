/**
 * Framework-agnostic error type raised by the live-quiz state machine.
 *
 * Like the quiz engine, this package stays pure and does NOT depend on the
 * platform AppError. The Socket.IO adapter catches {@link LiveQuizError} and
 * turns it into an error acknowledgement on the wire.
 */
export type LiveQuizErrorCode =
  | "ALREADY_ANSWERED"
  | "DEADLINE_PASSED"
  | "DUPLICATE_NICKNAME"
  | "INVALID_NICKNAME"
  | "INVALID_STATE"
  | "NO_QUESTIONS"
  | "NOT_FOUND";

export class LiveQuizError extends Error {
  readonly code: LiveQuizErrorCode;

  constructor(code: LiveQuizErrorCode, message: string) {
    super(message);
    this.name = "LiveQuizError";
    this.code = code;
  }
}
