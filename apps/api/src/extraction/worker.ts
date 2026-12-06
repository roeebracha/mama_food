import type { ExtractionJob } from "@mama/shared";
import { ZodError } from "zod";

import type { Caller, LibraryStore } from "../store";
import { draftFromModel, failJob, finishJob } from "./draft";

export type ModelCall = (input: {
  modelId: string;
  bytes: Uint8Array;
  sourceType: ExtractionJob["sourceType"];
}) => Promise<unknown>;

export async function runExtractionJob(input: {
  store: LibraryStore;
  caller: Caller;
  job: ExtractionJob;
  bytes: Uint8Array | null;
  modelId: string | undefined;
  callModel: ModelCall;
}): Promise<ExtractionJob> {
  const processing = {
    ...input.job,
    status: "processing" as const,
    updatedAt: new Date().toISOString(),
  };
  await input.store.saveJob(input.caller, processing);
  if (!input.bytes) {
    const failed = failJob(processing, "התמונה לא נמצאה באחסון.");
    await input.store.saveJob(input.caller, failed);
    return failed;
  }
  if (!input.modelId) {
    const failed = failJob(processing, "חסר EXTRACTION_MODEL.");
    await input.store.saveJob(input.caller, failed);
    return failed;
  }
  try {
    const output = await input.callModel({
      modelId: input.modelId,
      bytes: input.bytes,
      sourceType: input.job.sourceType,
    });
    const done = finishJob(
      processing,
      draftFromModel(output, input.job.sourceType, input.job.imageRefs),
    );
    await input.store.saveJob(input.caller, done);
    return done;
  } catch (error) {
    const message =
      error instanceof ZodError
        ? "המודל החזיר מתכון שלא עבר את החוזה."
        : error instanceof Error
          ? error.message
          : "extraction-failed";
    const failed = failJob(processing, message);
    await input.store.saveJob(input.caller, failed);
    return failed;
  }
}
