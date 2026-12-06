import type { ExtractionJob } from "@mama/shared";
import { ZodError } from "zod";

import type { Caller, LibraryStore } from "../store";
import { draftFromModel, failJob, finishJob } from "./draft";
import { EXTRACTION_FAILED_MESSAGE, IMAGE_NOT_FOUND_MESSAGE, IMAGE_READ_FAILED_MESSAGE } from "./messages";

export type ExtractionLog = (message: string, error: unknown) => void;

function defaultLog(message: string, error: unknown): void {
  console.error(message, error);
}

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
  log?: ExtractionLog;
}): Promise<ExtractionJob> {
  const log = input.log ?? defaultLog;
  const processing = {
    ...input.job,
    status: "processing" as const,
    updatedAt: new Date().toISOString(),
  };
  await input.store.saveJob(input.caller, processing);
  if (!input.bytes) {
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
    log(
      error instanceof ZodError ? "extraction draft failed schema" : "extraction model call failed",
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
  const path = input.job.imageRefs[0]?.path ?? "";
  let bytes: Uint8Array | null = null;
  if (path) {
    try {
      bytes = await input.readImage(input.caller.jwt, path);
    } catch (error) {
      log("extraction image read failed", error);
      const current = (await input.store.getJob(input.caller, input.job.id)) ?? input.job;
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
    job: input.job,
    bytes,
    modelId: input.modelId,
    callModel: input.callModel,
    log,
  });
}
