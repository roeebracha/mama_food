import {
  extractionJobSchema,
  type ExtractionJob,
  type ImageSourceType,
  type RecipeDraft,
} from "@mama/shared";

import type { ExtractionService } from "./types";

type Clock = () => string;

export type MockExtractionOptions = {
  processingMs?: number;
  doneMs?: number;
  now?: Clock;
  draftFor: (
    sourceType: ImageSourceType,
    imageRefs: ExtractionJob["imageRefs"],
  ) => RecipeDraft;
};

const defaultNow = () => new Date().toISOString();

export class MockExtractionService implements ExtractionService {
  private readonly jobs = new Map<string, ExtractionJob>();
  private readonly processingMs: number;
  private readonly doneMs: number;
  private readonly now: Clock;
  private readonly draftFor: MockExtractionOptions["draftFor"];

  constructor(options: MockExtractionOptions) {
    this.processingMs = options.processingMs ?? 700;
    this.doneMs = options.doneMs ?? 1800;
    this.now = options.now ?? defaultNow;
    this.draftFor = options.draftFor;
  }

  async start(
    input: Parameters<ExtractionService["start"]>[0],
  ): Promise<ExtractionJob> {
    const timestamp = this.now();
    const job = extractionJobSchema.parse({
      id: `job-${input.imageRefs[0]?.id ?? timestamp}`,
      status: "queued",
      sourceType: input.sourceType,
      imageRefs: input.imageRefs,
      result: null,
      error: null,
      createdAt: timestamp,
      updatedAt: timestamp,
    });
    this.jobs.set(job.id, job);

    setTimeout(() => {
      this.transition(job.id, { status: "processing", result: null, error: null });
    }, this.processingMs);
    setTimeout(() => {
      this.transition(job.id, {
        status: "done",
        result: this.draftFor(input.sourceType, job.imageRefs),
        error: null,
      });
    }, this.doneMs);

    return job;
  }

  async get(id: string): Promise<ExtractionJob | null> {
    return this.jobs.get(id) ?? null;
  }

  private transition(
    id: string,
    patch: Pick<ExtractionJob, "status" | "result" | "error">,
  ) {
    const current = this.jobs.get(id);
    if (!current || current.status === "done" || current.status === "failed") {
      return;
    }
    const next = extractionJobSchema.parse({
      ...current,
      ...patch,
      updatedAt: this.now(),
    });
    this.jobs.set(id, next);
  }
}
