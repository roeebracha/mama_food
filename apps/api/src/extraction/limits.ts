import { STUCK_PROCESSING_MS } from "./stuck";

export const DEFAULT_EXTRACTION_RATE_LIMIT = 10;
export const DEFAULT_EXTRACTION_RATE_WINDOW_SECONDS = 60 * 60;
const MAX_EXTRACTION_RATE_WINDOW_SECONDS = 30 * 24 * 60 * 60;

/** The model call is aborted before the 3-minute read-time safety net. */
export const DEFAULT_EXTRACTION_MODEL_TIMEOUT_MS = 90_000;

export type ExtractionRateLimit = {
  max: number;
  windowMs: number;
};

function positiveInt(value: string | undefined, fallback: number, max = Number.MAX_SAFE_INTEGER): number {
  if (value === undefined || value.trim() === "") {
    return fallback;
  }
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed) || parsed <= 0 || parsed > max) {
    return fallback;
  }
  return parsed;
}

export function extractionRateLimitFromEnv(
  env: Record<string, string | undefined> = process.env,
): ExtractionRateLimit {
  return {
    max: positiveInt(env.EXTRACTION_RATE_LIMIT, DEFAULT_EXTRACTION_RATE_LIMIT),
    windowMs:
      positiveInt(
        env.EXTRACTION_RATE_WINDOW_SECONDS,
        DEFAULT_EXTRACTION_RATE_WINDOW_SECONDS,
        MAX_EXTRACTION_RATE_WINDOW_SECONDS,
      ) * 1000,
  };
}

export function extractionModelTimeoutMs(
  env: Record<string, string | undefined> = process.env,
): number {
  return positiveInt(
    env.EXTRACTION_MODEL_TIMEOUT_MS,
    DEFAULT_EXTRACTION_MODEL_TIMEOUT_MS,
    STUCK_PROCESSING_MS - 1,
  );
}

/** How far the server will go to read one page the cook shared. */
export const DEFAULT_PAGE_TIMEOUT_MS = 15_000;
export const DEFAULT_PAGE_MAX_BYTES = 4 * 1024 * 1024;
export const DEFAULT_PAGE_MAX_CHARS = 20_000;
/** A share link usually redirects once or twice. Three hops is generous. */
export const PAGE_MAX_HOPS = 3;

export type PageFetchLimits = {
  timeoutMs: number;
  maxBytes: number;
  maxChars: number;
  maxHops: number;
};

export function pageFetchLimitsFromEnv(
  env: Record<string, string | undefined> = process.env,
): PageFetchLimits {
  return {
    // The page fetch is part of the same job as the model call, so it may not
    // outlast the model's own window.
    timeoutMs: positiveInt(
      env.EXTRACTION_PAGE_TIMEOUT_MS,
      DEFAULT_PAGE_TIMEOUT_MS,
      extractionModelTimeoutMs(env),
    ),
    maxBytes: positiveInt(env.EXTRACTION_PAGE_MAX_BYTES, DEFAULT_PAGE_MAX_BYTES),
    maxChars: positiveInt(env.EXTRACTION_PAGE_MAX_CHARS, DEFAULT_PAGE_MAX_CHARS),
    maxHops: PAGE_MAX_HOPS,
  };
}
