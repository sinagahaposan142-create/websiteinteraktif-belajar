import { describe, expect, it } from "vitest";

import { isDefined, isNonEmptyString } from "./predicates";

describe("shared predicates", () => {
  it("recognizes defined values", () => {
    expect([0, null, "", undefined].filter(isDefined)).toEqual([0, ""]);
  });

  it("accepts only non-empty strings", () => {
    expect(isNonEmptyString(" BelajarGratis ")).toBe(true);
    expect(isNonEmptyString("   ")).toBe(false);
    expect(isNonEmptyString(42)).toBe(false);
  });
});
