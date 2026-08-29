import { describe, expect, it } from "vitest";

import { EnvironmentValidationError, getApplicationEnv, getServerEnv } from "./env";

const databaseUrl = "postgresql://user:password@localhost:5432/belajargratis";

describe("server environment", () => {
  it("applies safe development defaults", () => {
    const env = getServerEnv({ DATABASE_URL: databaseUrl });

    expect(env.APP_NAME).toBe("BelajarGratis");
    expect(env.DATABASE_CONNECTION_TIMEOUT_MS).toBe(5_000);
    expect(env.DATABASE_HEALTH_TIMEOUT_MS).toBe(5_000);
    expect(env.LOG_LEVEL).toBe("info");
    expect(env.NODE_ENV).toBe("development");
  });

  it.each(["mysql://localhost/example", "postgresql://", "not-a-url"])(
    "rejects malformed database URL %s",
    (invalidUrl) => {
      expect(() => getServerEnv({ DATABASE_URL: invalidUrl })).toThrow(
        EnvironmentValidationError,
      );
    },
  );

  it("validates application configuration independently from database configuration", () => {
    expect(getApplicationEnv({ APP_URL: "https://belajar.example" })).toMatchObject({
      APP_NAME: "BelajarGratis",
      APP_URL: "https://belajar.example",
    });
  });

  it("rejects a non-web application URL", () => {
    expect(() => getApplicationEnv({ APP_URL: "ftp://belajar.example" })).toThrow(
      EnvironmentValidationError,
    );
  });
});
