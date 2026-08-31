import { createHash, randomBytes, timingSafeEqual } from "node:crypto";

const TOKEN_BYTE_LENGTH = 32;

/**
 * Generates a high-entropy, URL-safe opaque token. Used for both session
 * tokens and password-reset tokens. The raw value is only ever transmitted to
 * the owning client; the persistence layer stores {@link hashToken} of it.
 */
export function generateToken(): string {
  return randomBytes(TOKEN_BYTE_LENGTH).toString("base64url");
}

/**
 * Derives the storage representation of a token. Because the source token is
 * already high-entropy, a fast SHA-256 digest is sufficient and appropriate
 * (unlike passwords, which require a slow KDF).
 */
export function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

/** Constant-time comparison of two token hashes. */
export function tokenHashesMatch(a: string, b: string): boolean {
  const bufferA = Buffer.from(a, "utf8");
  const bufferB = Buffer.from(b, "utf8");
  if (bufferA.length !== bufferB.length) {
    return false;
  }
  return timingSafeEqual(bufferA, bufferB);
}
