import { AppError } from "@belajargratis/utils";
import { type z } from "zod";

import type { ApiErrorDetail } from "@belajargratis/shared-types";

export function formatValidationIssues(error: z.ZodError): readonly ApiErrorDetail[] {
  return error.issues.map((issue) => ({
    field: issue.path.length > 0 ? issue.path.map(String).join(".") : undefined,
    message: issue.message,
  }));
}

export function validate<T>(schema: z.ZodType<T>, input: unknown): T {
  const result = schema.safeParse(input);

  if (!result.success) {
    throw new AppError("The request data is invalid.", {
      code: "VALIDATION_ERROR",
      details: formatValidationIssues(result.error),
      statusCode: 422,
    });
  }

  return result.data;
}
