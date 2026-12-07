import { describe, expect, it } from "vitest";

import { extractionModelTimeoutMs, extractionRateLimitFromEnv } from "./limits";
import { STUCK_PROCESSING_MS } from "./stuck";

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

describe("extraction model timeout", () => {
  it("defaults to 90 seconds, under the stuck window", () => {
    expect(extractionModelTimeoutMs({})).toBe(90_000);
    expect(extractionModelTimeoutMs({})).toBeLessThan(STUCK_PROCESSING_MS);
  });

  it("reads a positive integer that stays below the stuck window", () => {
    expect(extractionModelTimeoutMs({ EXTRACTION_MODEL_TIMEOUT_MS: "45000" })).toBe(45_000);
  });

  it("falls back when the value is empty, not an integer, or not below 3 minutes", () => {
    expect(extractionModelTimeoutMs({ EXTRACTION_MODEL_TIMEOUT_MS: "" })).toBe(90_000);
    expect(extractionModelTimeoutMs({ EXTRACTION_MODEL_TIMEOUT_MS: "0" })).toBe(90_000);
    expect(extractionModelTimeoutMs({ EXTRACTION_MODEL_TIMEOUT_MS: "nope" })).toBe(90_000);
    expect(extractionModelTimeoutMs({ EXTRACTION_MODEL_TIMEOUT_MS: String(STUCK_PROCESSING_MS) })).toBe(
      90_000,
    );
    expect(
      extractionModelTimeoutMs({ EXTRACTION_MODEL_TIMEOUT_MS: String(STUCK_PROCESSING_MS + 1) }),
    ).toBe(90_000);
  });
});
