import { describe, expect, it } from "vitest";

import { joinSecureValue, splitSecureValue } from "./storage";

describe("secure-store chunks", () => {
  it("round-trips a value larger than one chunk", () => {
    const value = "א".repeat(5000);
    const parts = splitSecureValue(value, 1800);
    expect(parts.length).toBeGreaterThan(1);
    expect(joinSecureValue(parts)).toBe(value);
  });
});
