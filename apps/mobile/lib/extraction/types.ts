import type { ExtractionJob, ExtractionJobStart } from "@mama/shared";

/**
 * The port the screen talks to. The mock and the HTTP client both return an
 * ExtractionJob. A job starts from one photo or one page (ADR-026). The phone
 * never calls a model.
 */
export interface ExtractionService {
  start(input: ExtractionJobStart): Promise<ExtractionJob>;
  get(id: string): Promise<ExtractionJob | null>;
}
