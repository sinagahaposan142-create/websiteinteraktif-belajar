import { createLogger } from "@belajargratis/logger";
import type { ApiFailure, ApiSuccess } from "@belajargratis/shared-types";
import { AppError } from "@belajargratis/utils";
import { describe, expect, it } from "vitest";

import { createApiHandler } from "./handler";

const logger = createLogger({
  APP_NAME: "ApiTest",
  LOG_LEVEL: "silent",
  NODE_ENV: "test",
});

describe("createApiHandler", () => {
  it("wraps successful data and propagates a safe request ID", async () => {
    const handler = createApiHandler({
      handler: () => ({ status: "ok" as const }),
      logger,
      operation: "test.success",
    });
    const response = await handler(
      new Request("http://localhost/api/test", {
        headers: { "x-request-id": "request-123" },
      }),
    );
    const body = (await response.json()) as ApiSuccess<{ status: "ok" }>;

    expect(response.status).toBe(200);
    expect(response.headers.get("x-request-id")).toBe("request-123");
    expect(body).toMatchObject({
      data: { status: "ok" },
      meta: { requestId: "request-123" },
      success: true,
    });
  });

  it("replaces an unsafe client request ID", async () => {
    const handler = createApiHandler({
      handler: () => null,
      logger,
      operation: "test.request-id",
    });
    const response = await handler(
      new Request("http://localhost/api/test", {
        headers: { "x-request-id": "invalid id with spaces" },
      }),
    );

    expect(response.headers.get("x-request-id")).not.toBe("invalid id with spaces");
    expect(response.headers.get("x-request-id")).toMatch(/^[0-9a-f-]{36}$/);
  });

  it("maps application errors to the shared failure envelope", async () => {
    const handler = createApiHandler({
      handler: () => {
        throw new AppError("Missing resource", {
          code: "NOT_FOUND",
          statusCode: 404,
        });
      },
      logger,
      operation: "test.failure",
    });
    const response = await handler(new Request("http://localhost/api/test"));
    const body = (await response.json()) as ApiFailure;

    expect(response.status).toBe(404);
    expect(body.error).toEqual({ code: "NOT_FOUND", message: "Missing resource" });
  });
});
