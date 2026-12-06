import type { ExtractableSourceType, ExtractionJob, ImageRef } from "@mama/shared";

/**
 * The port the screen talks to. The mock and, later, the HTTP client both
 * return an ExtractionJob. The phone never calls a model.
 */
export interface ExtractionService {
  start(input: {
    sourceType: ExtractableSourceType;
    imageRefs: ImageRef[];
  }): Promise<ExtractionJob>;
  get(id: string): Promise<ExtractionJob | null>;
}
