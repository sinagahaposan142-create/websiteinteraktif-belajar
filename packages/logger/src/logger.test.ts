import { Writable } from "node:stream";

import { describe, expect, it } from "vitest";

import { createLogger } from "./logger";

const environment = {
  APP_NAME: "BelajarGratisTest",
  LOG_LEVEL: "trace",
  NODE_ENV: "test",
};

describe("logger", () => {
  it("uses validated application metadata without requiring database configuration", () => {
    const logger = createLogger({ ...environment, LOG_LEVEL: "silent" });

    expect(logger.level).toBe("silent");
    expect(logger.bindings()).toMatchObject({
      environment: "test",
      service: "BelajarGratisTest",
    });
  });

  it("serializes errors and redacts sensitive values", () => {
    let output = "";
    const destination = new Writable({
      write(chunk, _encoding, callback) {
        output += chunk.toString();
        callback();
      },
    });
    const logger = createLogger(environment, destination);

    logger.error({ err: new Error("diagnostic message"), password: "secret" }, "request failed");

    const record = JSON.parse(output.trim()) as {
      err: { message: string; stack: string; type: string };
      password: string;
    };
    expect(record.err).toMatchObject({ message: "diagnostic message", type: "Error" });
    expect(record.err.stack).toContain("diagnostic message");
    expect(record.password).toBe("[REDACTED]");
  });
});
