import { createApiHandler } from "@belajargratis/api";
import type { AuthSession } from "@belajargratis/shared-types";
import { loginSchema, validate } from "@belajargratis/validation";

import { getRequestContext, loginUser } from "@/server/auth";
import { setSessionCookie } from "@/server/auth/cookie-writer";
import { readJsonBody } from "@/server/http/read-json-body";

export const dynamic = "force-dynamic";

export const POST = createApiHandler<AuthSession>({
  handler: async (request) => {
    const input = validate(loginSchema, await readJsonBody(request));
    const established = await loginUser(input, getRequestContext(request));
    await setSessionCookie(established.token);
    return established.auth;
  },
  operation: "auth.login",
});
