import type { ExtractionJob } from "@mama/shared";

import { failJob } from "./draft";
import { STUCK_JOB_MESSAGE } from "./messages";

/** A processing job at least this old is failed the next time it is read. */
export const STUCK_PROCESSING_MS = 3 * 60 * 1000;

export function expireStuckProcessingJob(
  job: ExtractionJob,
  now: Date,
  limitMs = STUCK_PROCESSING_MS,
): ExtractionJob | null {
  if (job.status !== "processing") {
    return null;
  }
  const updatedAt = Date.parse(job.updatedAt);
  if (!Number.isFinite(updatedAt)) {
    return null;
  }
  if (now.getTime() - updatedAt < limitMs) {
    return null;
  }
  return failJob(job, STUCK_JOB_MESSAGE, now);
}
