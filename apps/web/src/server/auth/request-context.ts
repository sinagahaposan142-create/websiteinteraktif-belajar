import { getServerEnv } from "@belajargratis/config";
import type { SessionCookieConfig } from "@belajargratis/auth";

export interface RequestContext {
  readonly ipAddress?: string;
  readonly userAgent?: string;
}

/**
 * Resolves the session cookie configuration from validated environment. Kept in
 * one place so cookie name/secure/ttl stay consistent across set and clear.
 */
export function getSessionCookieConfig(): SessionCookieConfig {
  const env = getServerEnv();
  return {
    name: env.SESSION_COOKIE_NAME,
    secure: env.SESSION_COOKIE_SECURE,
    ttlHours: env.SESSION_TTL_HOURS,
  };
}

/** Reads a specific cookie value from a request's Cookie header. */
export function readCookie(request: Request, name: string): string | undefined {
  const header = request.headers.get("cookie");
  if (!header) {
    return undefined;
  }

  for (const part of header.split(";")) {
    const separatorIndex = part.indexOf("=");
    if (separatorIndex === -1) {
      continue;
    }
    const key = part.slice(0, separatorIndex).trim();
    if (key === name) {
      return decodeURIComponent(part.slice(separatorIndex + 1).trim());
    }
  }

  return undefined;
}

function firstForwardedFor(value: string | null): string | undefined {
  if (!value) {
    return undefined;
  }
  const first = value.split(",")[0]?.trim();
  return first && first.length > 0 ? first : undefined;
}

/**
 * Extracts client metadata for audit logging. `x-forwarded-for` is honoured for
 * deployments behind a trusted proxy; values are best-effort and never trusted
 * for authorization decisions.
 */
export function getRequestContext(request: Request): RequestContext {
  const userAgent = request.headers.get("user-agent") ?? undefined;
  const ipAddress =
    firstForwardedFor(request.headers.get("x-forwarded-for")) ??
    request.headers.get("x-real-ip") ??
    undefined;

  return { ipAddress, userAgent };
}
