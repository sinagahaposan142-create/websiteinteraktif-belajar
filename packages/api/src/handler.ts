import { getLogger, type Logger } from "@belajargratis/logger";
import type { ApiSuccess } from "@belajargratis/shared-types";
import { createId, isNonEmptyString } from "@belajargratis/utils";

import { normalizeError } from "./error-response";

const acceptedRequestId = /^[A-Za-z0-9._:-]{1,128}$/;

interface ApiHandlerOptions<T> {
  readonly handler: (request: Request) => Promise<T> | T;
  readonly logger?: Logger;
  readonly operation: string;
  readonly successStatus?: number;
}

function getRequestId(request: Request): string {
  const providedId = request.headers.get("x-request-id");
  return isNonEmptyString(providedId) && acceptedRequestId.test(providedId)
    ? providedId
    : createId();
}

export function createApiHandler<T>(
  options: ApiHandlerOptions<T>,
): (request: Request) => Promise<Response> {
  return async (request: Request): Promise<Response> => {
    const requestId = getRequestId(request);
    const startedAt = performance.now();
    let logger: Logger | undefined;

    try {
      logger = (options.logger ?? getLogger()).child({
        operation: options.operation,
        requestId,
      });

      const data = await options.handler(request);
      const response: ApiSuccess<T> = {
        success: true,
        data,
        meta: {
          requestId,
          timestamp: new Date().toISOString(),
        },
      };

      logger.info(
        {
          durationMs: Math.round((performance.now() - startedAt) * 100) / 100,
          method: request.method,
          path: new URL(request.url).pathname,
          statusCode: options.successStatus ?? 200,
        },
        "API request completed",
      );

      return Response.json(response, {
        headers: { "x-request-id": requestId },
        status: options.successStatus ?? 200,
      });
    } catch (err) {
      const normalized = normalizeError(err, requestId);
      const logContext = {
        durationMs: Math.round((performance.now() - startedAt) * 100) / 100,
        err,
        method: request.method,
        path: new URL(request.url).pathname,
        statusCode: normalized.statusCode,
      };

      if (normalized.statusCode >= 500) {
        logger?.error(logContext, "API request failed");
      } else {
        logger?.warn(logContext, "API request rejected");
      }

      return Response.json(normalized.body, {
        headers: { "x-request-id": requestId },
        status: normalized.statusCode,
      });
    }
  };
}
