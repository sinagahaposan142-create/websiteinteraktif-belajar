import { getServerEnv } from "@belajargratis/config";
import { PrismaPg } from "@prisma/adapter-pg";

import { PrismaClient } from "./generated/prisma/client";

type DatabaseClient = PrismaClient;

const globalDatabase = globalThis as typeof globalThis & {
  belajarGratisDatabase?: DatabaseClient;
};

function createDatabaseClient(): DatabaseClient {
  const env = getServerEnv();
  const adapter = new PrismaPg({
    connectionString: env.DATABASE_URL,
    connectionTimeoutMillis: env.DATABASE_CONNECTION_TIMEOUT_MS,
    idleTimeoutMillis: 30_000,
    max: 10,
    query_timeout: env.DATABASE_HEALTH_TIMEOUT_MS,
    statement_timeout: env.DATABASE_HEALTH_TIMEOUT_MS,
  });

  return new PrismaClient({ adapter });
}

export function getDatabase(): DatabaseClient {
  globalDatabase.belajarGratisDatabase ??= createDatabaseClient();
  return globalDatabase.belajarGratisDatabase;
}

export async function closeDatabaseConnection(): Promise<void> {
  if (globalDatabase.belajarGratisDatabase) {
    await globalDatabase.belajarGratisDatabase.$disconnect();
    globalDatabase.belajarGratisDatabase = undefined;
  }
}

export type { DatabaseClient };
