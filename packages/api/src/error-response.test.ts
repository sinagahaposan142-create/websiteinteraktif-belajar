import { describe, expect, it } from "vitest";

import { AppError } from "@belajargratis/utils";

import { normalizeError } from "./error-response";

describe("normalizeError", () => {
  it("preserves safe application errors", () => {
    const result = normalizeError(
      new AppError("Invalid input", {
        code: "BAD_REQUEST",
        statusCode: 400,
      }),
      "request-1",
    );

    expect(result.statusCode).toBe(400);
    expect(result.body).toMatchObject({
      error: { code: "BAD_REQUEST", message: "Invalid input" },
      meta: { requestId: "request-1" },
      success: false,
    });
  });

  it("does not expose unexpected error details", () => {
    const result = normalizeError(new Error("database secret"), "request-2");

    expect(result.statusCode).toBe(500);
    expect(result.body.error).toEqual({
      code: "INTERNAL_ERROR",
      message: "An unexpected error occurred.",
    });
  });
});
