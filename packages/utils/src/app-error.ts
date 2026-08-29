import type { ApiErrorDetail, ErrorCode } from "@belajargratis/shared-types";

interface AppErrorOptions {
  readonly cause?: unknown;
  readonly code: ErrorCode;
  readonly details?: readonly ApiErrorDetail[];
  readonly expose?: boolean;
  readonly statusCode: number;
}

export class AppError extends Error {
  readonly code: ErrorCode;
  readonly details?: readonly ApiErrorDetail[];
  readonly expose: boolean;
  readonly statusCode: number;

  constructor(message: string, options: AppErrorOptions) {
    super(message, { cause: options.cause });
    this.name = "AppError";
    this.code = options.code;
    this.details = options.details;
    this.expose = options.expose ?? options.statusCode < 500;
    this.statusCode = options.statusCode;
  }
}
