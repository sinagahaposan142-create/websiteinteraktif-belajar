/**
 * Host authentication for the realtime service.
 *
 * A teacher hosts by presenting the SAME opaque platform session token that the
 * Next app issues in its httpOnly cookie. The realtime server validates it
 * exactly like the web app does — hash the token, look it up in the sessions
 * table, reject if expired or the account is not active — reusing
 * @belajargratis/auth so there is one session model, not two.
 *
 * Students, by contrast, join anonymously with a PIN + nickname (the standard
 * live-quiz UX); they carry no token. Either way the server is authoritative:
 * it never trusts a client-declared identity, role, or score.
 */
import { hashToken, isExpired, roleHasPermission } from "@belajargratis/auth";
import { getDatabase } from "@belajargratis/database";
import type { Role } from "@belajargratis/shared-types";

export interface HostIdentity {
  readonly role: Role;
  readonly userId: string;
}

export type ResolveHost = (token: string) => Promise<HostIdentity | null>;

/**
 * Default resolver: validates a platform session token against the database and
 * confirms the account is active AND carries the `live-quiz:host:own`
 * capability. Returns null for any failure (unknown/expired token, suspended
 * account, or a role that cannot host).
 */
export const databaseResolveHost: ResolveHost = async (token) => {
  if (typeof token !== "string" || token.length === 0) {
    return null;
  }
  const record = await getDatabase().session.findUnique({
    select: {
      expiresAt: true,
      user: { select: { id: true, role: true, status: true } },
    },
    where: { tokenHash: hashToken(token) },
  });
  if (!record || isExpired(record.expiresAt) || record.user.status !== "ACTIVE") {
    return null;
  }
  if (!roleHasPermission(record.user.role, "live-quiz:host:own")) {
    return null;
  }
  return { role: record.user.role, userId: record.user.id };
};
