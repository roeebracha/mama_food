import { describe, expect, it } from "vitest";

import { joinSecureValue, splitSecureValue, surplusChunkIndexes } from "./storage";

describe("secure-store chunks", () => {
  it("round-trips a value larger than one chunk", () => {
    const value = "א".repeat(5000);
    const parts = splitSecureValue(value, 1800);
    expect(parts.length).toBeGreaterThan(1);
    expect(joinSecureValue(parts)).toBe(value);
  });

  it("drops chunk indexes a shorter session no longer uses", () => {
    expect(surplusChunkIndexes(4, 2)).toEqual([2, 3]);
    expect(surplusChunkIndexes(2, 2)).toEqual([]);
    expect(surplusChunkIndexes(Number.NaN, 1)).toEqual([]);
  });
});
