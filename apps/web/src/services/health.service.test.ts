import { checkDatabaseConnection } from "@belajargratis/database";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { getApplicationHealth, getDatabaseHealth } from "./health.service";

vi.mock("@belajargratis/database", () => ({
  checkDatabaseConnection: vi.fn(),
}));

const mockedCheckDatabaseConnection = vi.mocked(checkDatabaseConnection);

describe("health service", () => {
  beforeEach(() => {
    mockedCheckDatabaseConnection.mockReset();
  });

  it("returns stable application metadata", () => {
    expect(getApplicationHealth()).toMatchObject({
      service: "BelajarGratis Web",
      status: "ok",
      version: "0.1.0",
    });
  });

  it("maps database failures to a safe service-unavailable error", async () => {
    mockedCheckDatabaseConnection.mockRejectedValue(new Error("connection secret"));

    await expect(getDatabaseHealth()).rejects.toMatchObject({
      code: "DATABASE_UNAVAILABLE",
      expose: true,
      statusCode: 503,
    });
  });
});
