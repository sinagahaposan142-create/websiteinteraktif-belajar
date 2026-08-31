import { createApiHandler } from "@belajargratis/api";

import { getRequestContext, getSessionCookieConfig, logoutSession, readCookie } from "@/server/auth";
import { clearSessionCookie } from "@/server/auth/cookie-writer";

export const dynamic = "force-dynamic";

export const POST = createApiHandler<{ readonly loggedOut: true }>({
  handler: async (request) => {
    const token = readCookie(request, getSessionCookieConfig().name);
    if (token) {
      await logoutSession(token, getRequestContext(request));
    }
    await clearSessionCookie();
    return { loggedOut: true };
  },
  operation: "auth.logout",
});
