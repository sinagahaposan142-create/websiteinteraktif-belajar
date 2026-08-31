import { createApiHandler } from "@belajargratis/api";
import { requestPasswordResetSchema, validate } from "@belajargratis/validation";

import { getRequestContext, requestPasswordReset } from "@/server/auth";
import { readJsonBody } from "@/server/http/read-json-body";

export const dynamic = "force-dynamic";

interface PasswordResetRequestResponse {
  readonly requested: true;
  readonly devToken?: string;
}

export const POST = createApiHandler<PasswordResetRequestResponse>({
  handler: async (request) => {
    const input = validate(requestPasswordResetSchema, await readJsonBody(request));
    const result = await requestPasswordReset(input, getRequestContext(request));
    return { devToken: result.devToken, requested: true };
  },
  operation: "auth.password_reset.request",
});
