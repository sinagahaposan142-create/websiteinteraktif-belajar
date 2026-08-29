import { describe, expect, it } from "vitest";
import { z } from "zod";

import { AppError } from "@belajargratis/utils";

import { validate } from "./validate";

const inputSchema = z.object({
  name: z.string().min(2),
});

describe("validate", () => {
  it("returns parsed input", () => {
    expect(validate(inputSchema, { name: "BG" })).toEqual({ name: "BG" });
  });

  it("throws a normalized validation error", () => {
    try {
      validate(inputSchema, { name: "" });
      throw new Error("Expected validation to fail");
    } catch (error) {
      expect(error).toBeInstanceOf(AppError);
      expect(error).toMatchObject({ code: "VALIDATION_ERROR", statusCode: 422 });
    }
  });
});
