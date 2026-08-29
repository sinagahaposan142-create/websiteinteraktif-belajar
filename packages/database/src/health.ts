import { getServerEnv } from "@belajargratis/config";
import type { DatabaseHealth } from "@belajargratis/shared-types";

import { getDatabase } from "./client";

export interface DatabaseProbe {
  readonly $queryRawUnsafe: (query: string) => Promise<unknown>;
}

interface DatabaseHealthOptions {
  readonly database?: DatabaseProbe;
  readonly timeoutMs?: number;
}

async function withTimeout<T>(operation: Promise<T>, timeoutMs: number): Promise<T> {
  let timeout: ReturnType<typeof setTimeout> | undefined;
  const timeoutOperation = new Promise<never>((_resolve, reject) => {
    timeout = setTimeout(
      () => reject(new Error(`Database readiness probe timed out after ${timeoutMs}ms`)),
      timeoutMs,
    );
  });

  try {
    return await Promise.race([operation, timeoutOperation]);
  } finally {
    if (timeout) {
      clearTimeout(timeout);
    }
  }
}

export async function checkDatabaseConnection(
  options: DatabaseHealthOptions = {},
): Promise<DatabaseHealth> {
  const startedAt = performance.now();
  const database = options.database ?? getDatabase();
  const timeoutMs = options.timeoutMs ?? getServerEnv().DATABASE_HEALTH_TIMEOUT_MS;

  await withTimeout(database.$queryRawUnsafe("SELECT 1"), timeoutMs);

  return {
    latencyMs: Math.round((performance.now() - startedAt) * 100) / 100,
    status: "connected",
  };
}
