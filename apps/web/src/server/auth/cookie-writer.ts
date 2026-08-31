import {
  buildClearedSessionCookieAttributes,
  buildSessionCookieAttributes,
} from "@belajargratis/auth";
import { cookies } from "next/headers";

import { getSessionCookieConfig } from "./request-context";

/**
 * Writes the session token into an httpOnly cookie on the outgoing response.
 * Uses Next.js's request-scoped cookie store, which is applied to the Response
 * produced by the route handler.
 */
export async function setSessionCookie(token: string): Promise<void> {
  const config = getSessionCookieConfig();
  const store = await cookies();
  store.set(config.name, token, buildSessionCookieAttributes(config));
}

/** Clears the session cookie on the outgoing response. */
export async function clearSessionCookie(): Promise<void> {
  const config = getSessionCookieConfig();
  const store = await cookies();
  store.set(config.name, "", buildClearedSessionCookieAttributes(config));
}
