import { createApiHandler } from "@belajargratis/api";
import type { AuthSession } from "@belajargratis/shared-types";
import { registerSchema, validate } from "@belajargratis/validation";

import { getRequestContext, registerUser } from "@/server/auth";
import { setSessionCookie } from "@/server/auth/cookie-writer";
import { readJsonBody } from "@/server/http/read-json-body";

export const dynamic = "force-dynamic";

export const POST = createApiHandler<AuthSession>({
  handler: async (request) => {
    const input = validate(registerSchema, await readJsonBody(request));
    const established = await registerUser(input, getRequestContext(request));
    await setSessionCookie(established.token);
    return established.auth;
  },
  operation: "auth.register",
  successStatus: 201,
});
