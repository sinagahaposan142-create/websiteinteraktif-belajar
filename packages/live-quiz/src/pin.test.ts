import { describe, expect, it } from "vitest";

import { generateUniquePin, randomPin } from "./pin";

describe("randomPin", () => {
  it("produces a numeric string of the requested length", () => {
    const pin = randomPin(6, () => 7);
    expect(pin).toBe("777777");
  });
});

describe("generateUniquePin", () => {
  it("retries until it finds a free PIN", () => {
    const taken = new Set(["000000", "111111"]);
    // randomInt is called 6 times per candidate; emit all-0s, then all-1s, then
    // all-2s so the first two candidates are taken and the third is free.
    let call = 0;
    const pin = generateUniquePin({
      isTaken: (candidate) => taken.has(candidate),
      randomInt: () => Math.floor(call++ / 6),
    });
    expect(pin).toBe("222222");
  });

  it("throws when the PIN space is exhausted", () => {
    expect(() => generateUniquePin({ isTaken: () => true, randomInt: () => 0 })).toThrow();
  });
});
