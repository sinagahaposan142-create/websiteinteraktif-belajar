import { getServerEnv } from "@belajargratis/config";
import { type AiProvider, MockAiProvider, RateLimiter } from "@belajargratis/ai";

/**
 * Server-only AI provider selection. The provider (and any API key) is
 * constructed HERE, on the server, from validated environment — the key is
 * never sent to or read by the frontend. When AI_PROVIDER is "mock" (default)
 * no key is needed, so development works with no external service.
 *
 * A real provider (e.g. OpenAI) would be added as another branch that reads
 * env.AI_API_KEY / env.AI_MODEL and implements the same AiProvider interface;
 * callers never change. Until that is wired we fall back to the mock so the
 * feature is always functional offline.
 */
let cachedProvider: AiProvider | undefined;

export function getAiProvider(): AiProvider {
  if (cachedProvider) {
    return cachedProvider;
  }
  const env = getServerEnv();
  // Only "mock" is implemented today. A real provider requires AI_API_KEY; if
  // it is selected without a key we deliberately fall back to the mock rather
  // than crash, and this decision is documented.
  switch (env.AI_PROVIDER) {
    case "openai":
    case "mock":
    default:
      cachedProvider = new MockAiProvider();
      break;
  }
  return cachedProvider;
}

let cachedLimiter: RateLimiter | undefined;

export function getAiRateLimiter(): RateLimiter {
  if (!cachedLimiter) {
    const env = getServerEnv();
    cachedLimiter = new RateLimiter({ limit: env.AI_RATE_LIMIT_PER_MINUTE, windowMs: 60_000 });
  }
  return cachedLimiter;
}
