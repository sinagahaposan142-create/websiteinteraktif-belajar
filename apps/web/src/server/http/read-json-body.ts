import { AppError } from "@belajargratis/utils";

/**
 * Parses a request body as JSON, mapping malformed payloads to a safe,
 * exposable 400 error rather than an unhandled parser exception.
 */
export async function readJsonBody(request: Request): Promise<unknown> {
  try {
    const text = await request.text();
    if (text.trim().length === 0) {
      return {};
    }
    return JSON.parse(text);
  } catch {
    throw new AppError("The request body must be valid JSON.", {
      code: "BAD_REQUEST",
      expose: true,
      statusCode: 400,
    });
  }
}
