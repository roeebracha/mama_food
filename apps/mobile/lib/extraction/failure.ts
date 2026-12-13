import type { ExtractionJob, ExtractionJobStart } from "@mama/shared";

/**
 * Whose fault a failed extraction was, for Mama's face: `input` (the photo or the page had
 * nothing to read: `confused`, "try another") or `system` (our side or the network: `oops`,
 * "try again"). See design/patterns/ErrorState.md.
 *
 * A job carries no failure kind, only the Hebrew sentence the worker wrote
 * (apps/api/src/extraction/messages.ts), so this matches those sentences exactly. A sentence
 * it does not know is the input's, which is what every failure was before. The test in
 * failure.test.ts reads messages.ts and fails when a message is added without being sorted
 * here. The durable fix is a `failureKind` on the job (a follow-up, with the API change).
 */
export type ExtractionFailureKind = "input" | "system";

/** Failures where a second try of the same photo or page can work: the model, the network, a timeout. */
const SYSTEM_FAILURES: ReadonlySet<string> = new Set([
  "לא הצלחנו לפענח את התמונה. נסו שוב.", // EXTRACTION_FAILED_MESSAGE
  "לא הצלחנו לקרוא את התמונה. נסו שוב.", // IMAGE_READ_FAILED_MESSAGE
  "הפענוח ארך יותר מדי זמן. נסו שוב.", // STUCK_JOB_MESSAGE
  "לא הצלחנו לפתוח את הדף. נסו שוב.", // PAGE_READ_FAILED_MESSAGE
  "לא הצלחנו לפענח את הדף. נסו שוב.", // PAGE_EXTRACTION_FAILED_MESSAGE
]);

export function extractionFailureKind(error: string | null): ExtractionFailureKind {
  return error !== null && SYSTEM_FAILURES.has(error) ? "system" : "input";
}

/**
 * The request that starts the same job again, for "ננסה שוב" after a system failure.
 * The photo is already in storage and a failed job leaves it there, so nothing is uploaded again.
 * Null when the job has nothing to restart from.
 */
export function retryRequest(job: Pick<ExtractionJob, "sourceType" | "imageRefs" | "sourceUrl">): ExtractionJobStart | null {
  if (job.sourceType === "link") {
    return job.sourceUrl === null ? null : { sourceType: "link", sourceUrl: job.sourceUrl };
  }
  const [imageRef] = job.imageRefs;
  return imageRef === undefined || job.imageRefs.length !== 1
    ? null
    : { sourceType: job.sourceType, imageRefs: [imageRef] };
}
