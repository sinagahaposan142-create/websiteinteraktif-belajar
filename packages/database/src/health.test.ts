import { describe, expect, it, vi } from "vitest";

import { checkDatabaseConnection, type DatabaseProbe } from "./health";

describe("database health", () => {
  it("reports a successful probe", async () => {
    const database: DatabaseProbe = {
      $queryRawUnsafe: vi.fn().mockResolvedValue([{ result: 1 }]),
    };

    await expect(checkDatabaseConnection({ database, timeoutMs: 100 })).resolves.toMatchObject({
      status: "connected",
    });
    expect(database.$queryRawUnsafe).toHaveBeenCalledWith("SELECT 1");
  });

  it("fails within the configured timeout", async () => {
    const database: DatabaseProbe = {
      $queryRawUnsafe: vi.fn(() => new Promise(() => undefined)),
    };

    await expect(checkDatabaseConnection({ database, timeoutMs: 10 })).rejects.toThrow(
      "Database readiness probe timed out",
    );
  });
});
