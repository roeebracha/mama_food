import { extractionJobSchema, type ExtractionJob, type ImageRef, type ExtractableSourceType } from "@mama/shared";

import { ApiError, apiJson } from "../api/library";
import type { ExtractionService } from "./types";

export function createApiExtractionService(
  token: () => Promise<string | null>,
): ExtractionService {
  return {
    async start(input: { sourceType: ExtractableSourceType; imageRefs: ImageRef[] }) {
      const access = await token();
      if (!access) {
        throw new Error("signed-out");
      }
      const body = await apiJson<{ job: unknown }>("/v1/extraction-jobs", access, {
        method: "POST",
        body: input,
      });
      return extractionJobSchema.parse(body.job);
    },
    async get(id: string): Promise<ExtractionJob | null> {
      const access = await token();
      if (!access) {
        return null;
      }
      try {
        const body = await apiJson<{ job: unknown }>(`/v1/extraction-jobs/${id}`, access);
        return extractionJobSchema.parse(body.job);
      } catch (error) {
        if (error instanceof ApiError && error.status === 404) {
          return null;
        }
        throw error;
      }
    },
  };
}
