import { apiBaseUrl } from "../api/library";
import { currentAccessToken, endExpiredSession, refreshAccessToken } from "../auth/live-session";
import { createApiExtractionService } from "./api-extraction-service";
import { MockExtractionService } from "./mock-extraction-service";
import { mockExtractedDraft } from "./mock-draft";
import type { ExtractionService } from "./types";

const mock = new MockExtractionService({
  draftFor: (sourceType, imageRefs) =>
    mockExtractedDraft(sourceType, imageRefs, "cat-grandma"),
});

/**
 * Screens import this binding. With an API URL the phone polls the server job.
 * The mock stays for tests and for a review build that has no API.
 */
export const extractionService: ExtractionService = apiBaseUrl()
  ? createApiExtractionService(currentAccessToken, {
      refresh: refreshAccessToken,
      end: endExpiredSession,
    })
  : mock;
