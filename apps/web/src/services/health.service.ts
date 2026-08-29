import { checkDatabaseConnection } from "@belajargratis/database";
import type { ApplicationHealth, DatabaseHealth } from "@belajargratis/shared-types";
import { AppError } from "@belajargratis/utils";

const applicationVersion = "0.1.0";

export function getApplicationHealth(): ApplicationHealth {
  return {
    service: "BelajarGratis Web",
    status: "ok",
    timestamp: new Date().toISOString(),
    version: applicationVersion,
  };
}

export async function getDatabaseHealth(): Promise<DatabaseHealth> {
  try {
    return await checkDatabaseConnection();
  } catch (cause) {
    throw new AppError("The database is temporarily unavailable.", {
      cause,
      code: "DATABASE_UNAVAILABLE",
      expose: true,
      statusCode: 503,
    });
  }
}
