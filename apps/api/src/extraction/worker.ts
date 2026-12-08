import type { ExtractionJob } from "@mama/shared";
import { ZodError } from "zod";

import type { Caller, LibraryStore } from "../store";
import { draftFromModel, failJob, finishJob } from "./draft";
import { RecipeImageReadError } from "./image-read";
import { extractionModelTimeoutMs } from "./limits";
import { EXTRACTION_FAILED_MESSAGE, IMAGE_NOT_FOUND_MESSAGE, IMAGE_READ_FAILED_MESSAGE } from "./messages";

export type ExtractionLog = (message: string, error: unknown) => void;

function defaultLog(message: string, error: unknown): void {
  console.error(message, error);
}

export type ModelCall = (input: {
  jobId: string;
  modelId: string;
  bytes: Uint8Array;
  sourceType: ExtractionJob["sourceType"];
  abortSignal: AbortSignal;
}) => Promise<unknown>;

export function isModelTimeout(error: unknown): boolean {
  let current: unknown = error;
  for (let depth = 0; depth < 5 && current && typeof current === "object"; depth += 1) {
    const name = "name" in current ? String(current.name) : "";
    if (name === "TimeoutError" || name === "AbortError") {
      return true;
    }
    current = "cause" in current ? current.cause : undefined;
  }
  return false;
}

export async function runExtractionJob(input: {
  store: LibraryStore;
  caller: Caller;
  job: ExtractionJob;
  bytes: Uint8Array | null;
  modelId: string | undefined;
  callModel: ModelCall;
  log?: ExtractionLog;
}): Promise<ExtractionJob> {
  const log = input.log ?? defaultLog;
  // A scheduled run already claimed processing, including its updatedAt, so a
  // slow download counts toward the stuck limit. Do not stamp that clock again.
  const alreadyProcessing = input.job.status === "processing";
  const processing = alreadyProcessing
    ? input.job
    : {
        ...input.job,
        status: "processing" as const,
        updatedAt: new Date().toISOString(),
      };
  if (!alreadyProcessing) {
    await input.store.saveJob(input.caller, processing);
  }
  if (!input.bytes) {
    log("extraction image missing", {
      jobId: input.job.id,
      path: input.job.imageRefs[0]?.path ?? "",
    });
    const failed = failJob(processing, IMAGE_NOT_FOUND_MESSAGE);
    await input.store.saveJob(input.caller, failed);
    return failed;
  }
  if (!input.modelId) {
    log("EXTRACTION_MODEL is unset", new Error("EXTRACTION_MODEL is unset"));
    const failed = failJob(processing, EXTRACTION_FAILED_MESSAGE);
    await input.store.saveJob(input.caller, failed);
    return failed;
  }
  try {
    const output = await input.callModel({
      jobId: input.job.id,
      modelId: input.modelId,
      bytes: input.bytes,
      sourceType: input.job.sourceType,
      abortSignal: AbortSignal.timeout(extractionModelTimeoutMs()),
    });
    const done = finishJob(
      processing,
      draftFromModel(output, input.job.sourceType, input.job.imageRefs),
    );
    await input.store.saveJob(input.caller, done);
    return done;
  } catch (error) {
    log(
      error instanceof ZodError
        ? "extraction draft failed schema"
        : isModelTimeout(error)
          ? "extraction model call timed out"
          : "extraction model call failed",
      error,
    );
    const failed = failJob(processing, EXTRACTION_FAILED_MESSAGE);
    await input.store.saveJob(input.caller, failed);
    return failed;
  }
}

export async function runScheduledExtraction(input: {
  store: LibraryStore;
  caller: Caller;
  job: ExtractionJob;
  readImage: (jwt: string, path: string) => Promise<Uint8Array | null>;
  modelId: string | undefined;
  callModel: ModelCall;
  log?: ExtractionLog;
}): Promise<ExtractionJob> {
  const log = input.log ?? defaultLog;
  const processing = {
    ...input.job,
    status: "processing" as const,
    updatedAt: new Date().toISOString(),
  };
  await input.store.saveJob(input.caller, processing);
  const path = processing.imageRefs[0]?.path ?? "";
  let bytes: Uint8Array | null = null;
  if (path) {
    try {
      bytes = await input.readImage(input.caller.jwt, path);
    } catch (error) {
      const transient = error instanceof RecipeImageReadError && error.transient;
      log(transient ? "extraction image read failed (transient)" : "extraction image read failed", error);
      const current = (await input.store.getJob(input.caller, input.job.id)) ?? processing;
      if (current.status === "done" || current.status === "failed") {
        return current;
      }
      const failed = failJob(current, IMAGE_READ_FAILED_MESSAGE);
      await input.store.saveJob(input.caller, failed);
      return failed;
    }
  }
  return runExtractionJob({
    store: input.store,
    caller: input.caller,
    job: processing,
    bytes,
    modelId: input.modelId,
    callModel: input.callModel,
    log,
  });
}
