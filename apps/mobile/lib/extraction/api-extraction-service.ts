import { extractionJobSchema, type ExtractionJob, type ImageRef, type ExtractableSourceType } from "@mama/shared";

import { ApiError, apiJson } from "../api/library";
import type { ExtractionService } from "./types";

export function createApiExtractionService(
  token: () => Promise<string | null>,
  recovery?: {
    refresh: () => Promise<string | null>;
    end: () => Promise<void>;
  },
): ExtractionService {
  async function call<T>(run: (access: string) => Promise<T>): Promise<T> {
    const access = await token();
    if (!access) {
      if (recovery) {
        await recovery.end();
      }
      throw new Error("signed-out");
    }
    try {
      return await run(access);
    } catch (error) {
      if (!(error instanceof ApiError) || error.status !== 401 || !recovery) {
        throw error;
      }
    }
    const next = await recovery.refresh();
    if (!next) {
      await recovery.end();
      throw new Error("signed-out");
    }
    try {
      return await run(next);
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
        await recovery.end();
        throw new Error("signed-out", { cause: error });
      }
      throw error;
    }
  }

  return {
    async start(input: { sourceType: ExtractableSourceType; imageRefs: ImageRef[] }) {
      const body = await call((access) =>
        apiJson<{ job: unknown }>("/v1/extraction-jobs", access, {
          method: "POST",
          body: input,
        }),
      );
      return extractionJobSchema.parse(body.job);
    },
    async get(id: string): Promise<ExtractionJob | null> {
      try {
        const body = await call((access) =>
          apiJson<{ job: unknown }>(`/v1/extraction-jobs/${id}`, access),
        );
        return extractionJobSchema.parse(body.job);
      } catch (error) {
        if (error instanceof Error && error.message === "signed-out") {
          return null;
        }
        if (error instanceof ApiError && error.status === 404) {
          return null;
        }
        throw error;
      }
    },
  };
}
