import { z } from "zod";

const logLevels = ["fatal", "error", "warn", "info", "debug", "trace", "silent"] as const;

function isHttpUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
}

function isPostgreSqlUrl(value: string): boolean {
  try {
    const url = new URL(value);
    const hasDatabaseName = url.pathname.length > 1;
    const usesPostgreSql = url.protocol === "postgres:" || url.protocol === "postgresql:";
    return usesPostgreSql && url.hostname.length > 0 && hasDatabaseName;
  } catch {
    return false;
  }
}

export const applicationEnvSchema = z.object({
  APP_NAME: z.string().trim().min(1).default("BelajarGratis"),
  APP_URL: z
    .string()
    .refine(isHttpUrl, "APP_URL must be a valid HTTP(S) URL")
    .default("http://localhost:3000"),
  LOG_LEVEL: z.enum(logLevels).default("info"),
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
});

export const databaseEnvSchema = z.object({
  DATABASE_CONNECTION_TIMEOUT_MS: z.coerce.number().int().min(100).max(30_000).default(5_000),
  DATABASE_HEALTH_TIMEOUT_MS: z.coerce.number().int().min(100).max(30_000).default(5_000),
  DATABASE_URL: z.string().refine(isPostgreSqlUrl, "DATABASE_URL must be a valid PostgreSQL URL"),
});

const booleanFromEnv = z
  .union([z.boolean(), z.enum(["true", "false", "1", "0"])])
  .transform((value) => value === true || value === "true" || value === "1");

export const authEnvSchema = z.object({
  SESSION_COOKIE_NAME: z
    .string()
    .trim()
    .regex(/^[A-Za-z0-9_.-]{1,64}$/, "SESSION_COOKIE_NAME must be a valid cookie name")
    .default("bg_session"),
  SESSION_COOKIE_SECURE: booleanFromEnv.default(false),
  SESSION_TTL_HOURS: z.coerce.number().int().min(1).max(720).default(168),
  SESSION_IDLE_REFRESH_HOURS: z.coerce.number().int().min(1).max(720).default(24),
  PASSWORD_RESET_TTL_MINUTES: z.coerce.number().int().min(5).max(1_440).default(60),
});

/**
 * Environment for the standalone real-time (Socket.IO) service, apps/realtime.
 * It is validated separately from {@link serverEnvSchema} because that service
 * is deployed on its own long-running Node host (NOT Vercel serverless) and
 * needs its own port + CORS origin, while still reusing the same DATABASE_URL to
 * load published quizzes and persist final results.
 */
export const realtimeEnvSchema = applicationEnvSchema.extend(databaseEnvSchema.shape).extend({
  REALTIME_CORS_ORIGIN: z
    .string()
    .trim()
    .default("")
    .describe(
      "Comma-separated allow-list of browser origins. Empty = fail-closed: only " +
        "APP_URL is allowed. Set to * only to intentionally allow ANY origin.",
    ),
  REALTIME_HOST: z.string().trim().min(1).default("0.0.0.0"),
  REALTIME_PORT: z.coerce.number().int().min(1).max(65_535).default(4001),
});

/**
 * AI provider configuration. Read ONLY on the server — the API key must never
 * be exposed to the frontend (there is no NEXT_PUBLIC_* AI variable). When the
 * provider is "mock" (the default) no key is required, so development works with
 * no external service. A real provider requires AI_API_KEY to be set.
 */
export const aiEnvSchema = z.object({
  AI_PROVIDER: z.enum(["mock", "openai"]).default("mock"),
  AI_API_KEY: z.string().trim().default(""),
  AI_MODEL: z.string().trim().default("gpt-4o-mini"),
  AI_REQUEST_TIMEOUT_MS: z.coerce.number().int().min(1_000).max(120_000).default(30_000),
  AI_RATE_LIMIT_PER_MINUTE: z.coerce.number().int().min(1).max(600).default(10),
});

export const serverEnvSchema = applicationEnvSchema
  .extend(databaseEnvSchema.shape)
  .extend(authEnvSchema.shape)
  .extend(aiEnvSchema.shape);

export type AiEnv = z.infer<typeof aiEnvSchema>;
export type ApplicationEnv = z.infer<typeof applicationEnvSchema>;
export type AuthEnv = z.infer<typeof authEnvSchema>;
export type RealtimeEnv = z.infer<typeof realtimeEnvSchema>;
export type ServerEnv = z.infer<typeof serverEnvSchema>;

export class EnvironmentValidationError extends Error {
  readonly issues: readonly string[];

  constructor(issues: readonly string[]) {
    super(`Invalid environment configuration: ${issues.join("; ")}`);
    this.name = "EnvironmentValidationError";
    this.issues = issues;
  }
}

function parseEnvironment<T>(schema: z.ZodType<T>, input: NodeJS.ProcessEnv): T {
  const result = schema.safeParse(input);

  if (!result.success) {
    throw new EnvironmentValidationError(
      result.error.issues.map((issue) => {
        const path = issue.path.length > 0 ? issue.path.map(String).join(".") : "environment";
        return `${path}: ${issue.message}`;
      }),
    );
  }

  return result.data;
}

export function getApplicationEnv(input: NodeJS.ProcessEnv = process.env): ApplicationEnv {
  return parseEnvironment(applicationEnvSchema, input);
}

export function getServerEnv(input: NodeJS.ProcessEnv = process.env): ServerEnv {
  return parseEnvironment(serverEnvSchema, input);
}

export function getRealtimeEnv(input: NodeJS.ProcessEnv = process.env): RealtimeEnv {
  return parseEnvironment(realtimeEnvSchema, input);
}
