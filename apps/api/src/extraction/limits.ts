export const DEFAULT_EXTRACTION_RATE_LIMIT = 10;
export const DEFAULT_EXTRACTION_RATE_WINDOW_SECONDS = 60 * 60;
const MAX_EXTRACTION_RATE_WINDOW_SECONDS = 30 * 24 * 60 * 60;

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
