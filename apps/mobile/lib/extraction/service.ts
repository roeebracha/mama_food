import { MockExtractionService } from "./mock-extraction-service";
import { mockExtractedDraft } from "./mock-draft";
import type { ExtractionService } from "./types";

/**
 * Swap this binding for an HTTP client when apps/api exists.
 * Screens import `extractionService`, not the class.
 */
export const extractionService: ExtractionService = new MockExtractionService({
  draftFor: (sourceType, imageRefs) =>
    mockExtractedDraft(sourceType, imageRefs, "cat-grandma"),
});
