import { createApiHandler } from "@belajargratis/api";
import { confirmPasswordResetSchema, validate } from "@belajargratis/validation";

import { confirmPasswordReset, getRequestContext } from "@/server/auth";
import { readJsonBody } from "@/server/http/read-json-body";

export const dynamic = "force-dynamic";

export const POST = createApiHandler<{ readonly reset: true }>({
  handler: async (request) => {
    const input = validate(confirmPasswordResetSchema, await readJsonBody(request));
    await confirmPasswordReset(input, getRequestContext(request));
    return { reset: true };
  },
  operation: "auth.password_reset.confirm",
});
