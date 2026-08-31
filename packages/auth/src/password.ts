import { hash, verify } from "@node-rs/argon2";

/**
 * argon2 parameters. Aligned with current OWASP password storage guidance
 * (memory 19 MiB, 2 iterations, 1 lane). The `algorithm` option is omitted
 * deliberately: `@node-rs/argon2` defaults to Argon2id (verified in tests via
 * the `$argon2id$` hash prefix). Referencing its `Algorithm` const enum
 * directly is incompatible with `isolatedModules`. Parameters are tuned
 * centrally so a future upgrade only touches this constant.
 */
const HASHING_OPTIONS = {
  memoryCost: 19_456,
  timeCost: 2,
  parallelism: 1,
} as const;

export async function hashPassword(plainPassword: string): Promise<string> {
  return hash(plainPassword, HASHING_OPTIONS);
}

/**
 * Verifies a plaintext password against a stored argon2 hash. Any decoding or
 * verification error resolves to `false` rather than throwing, so callers never
 * leak whether a failure was caused by a bad password or a malformed hash.
 */
export async function verifyPassword(
  storedHash: string,
  plainPassword: string,
): Promise<boolean> {
  try {
    return await verify(storedHash, plainPassword);
  } catch {
    return false;
  }
}
