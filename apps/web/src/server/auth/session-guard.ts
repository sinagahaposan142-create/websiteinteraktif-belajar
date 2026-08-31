import { authorize, type AuthorizationRequest } from "@belajargratis/auth";
import type { AuthSession } from "@belajargratis/shared-types";
import { AppError } from "@belajargratis/utils";

import { getSessionCookieConfig, readCookie } from "./request-context";
import { resolveSession } from "./auth.service";

function unauthenticated(): AppError {
  return new AppError("Authentication is required.", {
    code: "UNAUTHORIZED",
    expose: true,
    statusCode: 401,
  });
}

/**
 * Resolves the active session for a request, or null when none is present.
 * Does not throw for anonymous requests.
 */
export async function getSessionFromRequest(request: Request): Promise<AuthSession | null> {
  const config = getSessionCookieConfig();
  const token = readCookie(request, config.name);
  if (!token) {
    return null;
  }
  return resolveSession(token);
}

/** Requires an authenticated session; throws 401 otherwise. */
export async function requireSession(request: Request): Promise<AuthSession> {
  const session = await getSessionFromRequest(request);
  if (!session) {
    throw unauthenticated();
  }
  return session;
}

/**
 * Requires an authenticated session that also satisfies an authorization
 * request. Throws 401 when unauthenticated and 403 when the subject lacks the
 * permission (or ownership for `:self` permissions).
 */
export async function requirePermission(
  request: Request,
  authorizationRequest: AuthorizationRequest,
): Promise<AuthSession> {
  const session = await requireSession(request);
  authorize(
    { id: session.user.id, role: session.user.role, status: session.user.status },
    authorizationRequest,
  );
  return session;
}
