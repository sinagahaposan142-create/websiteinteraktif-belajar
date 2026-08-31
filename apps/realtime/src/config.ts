/**
 * Realtime service configuration.
 *
 * Reads + validates the environment through the shared @belajargratis/config
 * module (the same zod-based, fail-fast pattern used by the rest of the
 * platform) so the standalone server never boots with an invalid configuration.
 */
import { getRealtimeEnv, type RealtimeEnv } from "@belajargratis/config";

export type RealtimeConfig = RealtimeEnv;

export function loadRealtimeConfig(env: NodeJS.ProcessEnv = process.env): RealtimeConfig {
  return getRealtimeEnv(env);
}

/**
 * Resolves the CORS origin Socket.IO should accept, FAIL-CLOSED by default:
 *
 * - `REALTIME_CORS_ORIGIN` empty (the default) → allow ONLY the app's own origin
 *   (`APP_URL`). We never silently fall back to `*`.
 * - a comma-separated list → that exact allow-list of origins.
 * - the literal `*` → any origin, but ONLY as a deliberate, explicit opt-in
 *   (documented as unsafe for production).
 */
export function resolveCorsOrigin(config: RealtimeConfig): string | string[] {
  const raw = config.REALTIME_CORS_ORIGIN.trim();
  if (raw === "*") {
    return "*";
  }
  if (raw.length > 0) {
    return raw
      .split(",")
      .map((origin) => origin.trim())
      .filter((origin) => origin.length > 0);
  }
  return [config.APP_URL];
}
