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

export const serverEnvSchema = applicationEnvSchema.extend(databaseEnvSchema.shape);

export type ApplicationEnv = z.infer<typeof applicationEnvSchema>;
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
