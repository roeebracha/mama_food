import { apiBaseUrl } from "../api/library";
import { getSupabase } from "../auth/client";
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
  ? createApiExtractionService(
      async () => (await getSupabase()?.auth.getSession())?.data.session?.access_token ?? null,
    )
  : mock;
