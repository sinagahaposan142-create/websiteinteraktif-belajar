import { describe, expect, it } from "vitest";

import { loadRealtimeConfig, resolveCorsOrigin, type RealtimeConfig } from "./config";

/** Builds a valid realtime config from an explicit env (never touches process.env). */
function config(overrides: Record<string, string> = {}): RealtimeConfig {
  return loadRealtimeConfig({
    DATABASE_URL: "postgresql://user:pass@localhost:5432/db",
    ...overrides,
  });
}

describe("resolveCorsOrigin — fail-closed default (issue 5)", () => {
  it("allows only APP_URL when REALTIME_CORS_ORIGIN is unset", () => {
    expect(resolveCorsOrigin(config({ APP_URL: "https://app.example.com" }))).toEqual([
      "https://app.example.com",
    ]);
  });

  it("does NOT default to a wildcard", () => {
    expect(resolveCorsOrigin(config())).not.toBe("*");
  });

  it("parses a comma-separated allow-list of origins", () => {
    expect(
      resolveCorsOrigin(
        config({ REALTIME_CORS_ORIGIN: "https://a.example.com, https://b.example.com" }),
      ),
    ).toEqual(["https://a.example.com", "https://b.example.com"]);
  });

  it("allows any origin ONLY when explicitly set to *", () => {
    expect(resolveCorsOrigin(config({ REALTIME_CORS_ORIGIN: "*" }))).toBe("*");
  });
});
