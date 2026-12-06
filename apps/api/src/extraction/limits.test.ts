import { describe, expect, it } from "vitest";

import { extractionRateLimitFromEnv } from "./limits";

describe("extraction rate limit config", () => {
  it("defaults to 10 jobs per hour", () => {
    expect(extractionRateLimitFromEnv({})).toEqual({ max: 10, windowMs: 3_600_000 });
  });

  it("reads positive integers from the environment", () => {
    expect(
      extractionRateLimitFromEnv({
        EXTRACTION_RATE_LIMIT: "4",
        EXTRACTION_RATE_WINDOW_SECONDS: "120",
      }),
    ).toEqual({ max: 4, windowMs: 120_000 });
  });

  it("falls back when the value is empty, zero, or not an integer", () => {
    expect(extractionRateLimitFromEnv({ EXTRACTION_RATE_LIMIT: "" }).max).toBe(10);
    expect(extractionRateLimitFromEnv({ EXTRACTION_RATE_LIMIT: "0" }).max).toBe(10);
    expect(extractionRateLimitFromEnv({ EXTRACTION_RATE_LIMIT: "-3" }).max).toBe(10);
    expect(extractionRateLimitFromEnv({ EXTRACTION_RATE_LIMIT: "10.5" }).max).toBe(10);
    expect(extractionRateLimitFromEnv({ EXTRACTION_RATE_WINDOW_SECONDS: "soon" }).windowMs).toBe(
      3_600_000,
    );
    expect(
      extractionRateLimitFromEnv({ EXTRACTION_RATE_WINDOW_SECONDS: "9007199254740991" }).windowMs,
    ).toBe(3_600_000);
  });
});
