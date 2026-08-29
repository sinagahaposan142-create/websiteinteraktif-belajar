import type { ApiFailure, ErrorCode } from "@belajargratis/shared-types";
import { AppError } from "@belajargratis/utils";

interface NormalizedError {
  readonly body: ApiFailure;
  readonly statusCode: number;
}

export function normalizeError(error: unknown, requestId: string): NormalizedError {
  const timestamp = new Date().toISOString();

  if (error instanceof AppError) {
    return {
      body: {
        success: false,
        error: {
          code: error.code,
          message: error.expose ? error.message : "An unexpected error occurred.",
          details: error.expose ? error.details : undefined,
        },
        meta: { requestId, timestamp },
      },
      statusCode: error.statusCode,
    };
  }

  return {
    body: {
      success: false,
      error: {
        code: "INTERNAL_ERROR" satisfies ErrorCode,
        message: "An unexpected error occurred.",
      },
      meta: { requestId, timestamp },
    },
    statusCode: 500,
  };
}
