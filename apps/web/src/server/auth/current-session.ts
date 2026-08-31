import "server-only";

import type { AuthSession } from "@belajargratis/shared-types";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";

import { resolveSession } from "./auth.service";
import { getSessionCookieConfig } from "./request-context";

/** Request-memoized session resolver for authenticated Server Components. */
export const getCurrentSession = cache(async (): Promise<AuthSession | null> => {
  const config = getSessionCookieConfig();
  const token = (await cookies()).get(config.name)?.value;
  return token ? resolveSession(token) : null;
});

export async function requireCurrentSession(): Promise<AuthSession> {
  const session = await getCurrentSession();
  if (!session) redirect("/login?next=/dashboard");
  return session;
}
