import type { ExtractionJob } from "@mama/shared";
import { ZodError } from "zod";

import type { Caller, LibraryStore } from "../store";
import { draftFromModel, failJob, finishJob } from "./draft";
import { RecipeImageReadError } from "./image-read";
import { extractionModelTimeoutMs, pageFetchLimitsFromEnv, type PageFetchLimits } from "./limits";
import {
  EXTRACTION_FAILED_MESSAGE,
  IMAGE_NOT_FOUND_MESSAGE,
  IMAGE_READ_FAILED_MESSAGE,
  PAGE_BLOCKED_MESSAGE,
  PAGE_EXTRACTION_FAILED_MESSAGE,
  PAGE_NOT_FOUND_MESSAGE,
  PAGE_NO_RECIPE_MESSAGE,
  PAGE_READ_FAILED_MESSAGE,
  PAGE_REFUSED_MESSAGE,
} from "./messages";
import { fetchRecipePage, PageFetchError, type PageFetchRefusal } from "./page-fetch";
import { recipeFromPage } from "./page-recipe";
import { textFromHtml } from "./page-text";

/**
 * What may be written to a log about a link the cook shared: its origin, never
 * its path, query or fragment, which can hold a share token or a session id.
 */
export function siteForLog(value: string): string {
  try {
    return new URL(value).origin;
  } catch {
    return "(not a web address)";
  }
}

export type ExtractionLog = (message: string, error: unknown) => void;

function defaultLog(message: string, error: unknown): void {
  console.error(message, error);
}

/**
 * What a log may keep of an error: its name and message. The error object
 * itself is not logged, because a model provider's error can carry the
 * request body (the photo or page text) and the raw response.
 */
export function errorSummary(error: unknown): { name: string; message: string } {
  if (error instanceof Error) {
    return { name: error.name, message: error.message.slice(0, 500) };
  }
  return {
    name: typeof error,
    message: typeof error === "string" ? error.slice(0, 500) : "(not an Error)",
  };
}

/** What the model is given: the photo's bytes, or the page as text. */
export type ModelSource =
  | { kind: "image"; bytes: Uint8Array; mediaType?: string }
  | { kind: "page"; text: string; url: string };

export type ModelCall = (input: {
  jobId: string;
  modelId: string;
  source: ModelSource;
  sourceType: ExtractionJob["sourceType"];
  abortSignal: AbortSignal;
}) => Promise<unknown>;

/** One Hebrew sentence per reason a page could not be read. */
export function pageFailureMessage(reason: PageFetchRefusal): string {
  switch (reason) {
    case "not-web":
    case "port-not-web":
    case "host-not-public":
    case "host-unknown":
      return PAGE_BLOCKED_MESSAGE;
    case "not-found":
      return PAGE_NOT_FOUND_MESSAGE;
    case "refused-by-site":
      return PAGE_REFUSED_MESSAGE;
    case "not-a-page":
      return PAGE_NO_RECIPE_MESSAGE;
    default:
      return PAGE_READ_FAILED_MESSAGE;
  }
}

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
  source: ModelSource | null;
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
  if (!input.source) {
    log("extraction image missing", {
      jobId: input.job.id,
      path: input.job.imageRefs[0]?.path ?? "",
    });
    const failed = failJob(processing, IMAGE_NOT_FOUND_MESSAGE);
    await input.store.saveJob(input.caller, failed);
    return failed;
  }
  const modelFailure =
    input.job.sourceType === "link" ? PAGE_EXTRACTION_FAILED_MESSAGE : EXTRACTION_FAILED_MESSAGE;
  if (!input.modelId) {
    log("EXTRACTION_MODEL is unset", new Error("EXTRACTION_MODEL is unset"));
    const failed = failJob(processing, modelFailure);
    await input.store.saveJob(input.caller, failed);
    return failed;
  }
  try {
    const output = await input.callModel({
      jobId: input.job.id,
      modelId: input.modelId,
      source: input.source,
      sourceType: input.job.sourceType,
      abortSignal: AbortSignal.timeout(extractionModelTimeoutMs()),
    });
    const done = finishJob(
      processing,
      draftFromModel(output, input.job),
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
      errorSummary(error),
    );
    const failed = failJob(processing, modelFailure);
    await input.store.saveJob(input.caller, failed);
    return failed;
  }
}

export async function runScheduledExtraction(input: {
  store: LibraryStore;
  caller: Caller;
  job: ExtractionJob;
  readImage: (jwt: string, path: string) => Promise<Uint8Array | null>;
  fetchPage?: typeof fetchRecipePage;
  pageLimits?: PageFetchLimits;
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
  if (processing.sourceType === "link") {
    return runPageExtraction({ ...input, job: processing, log });
  }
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
    source: bytes === null ? null : { kind: "image", bytes },
    modelId: input.modelId,
    callModel: input.callModel,
    log,
  });
}

/**
 * A link job. The page is fetched here, not by the model: the model never
 * reaches the network (ADR-006), and the fetch is the part that needs limits
 * (ADR-026). The page's own structured recipe wins when it has one, because it
 * is free, instant, and cannot invent an ingredient.
 */
async function runPageExtraction(input: {
  store: LibraryStore;
  caller: Caller;
  job: ExtractionJob;
  fetchPage?: typeof fetchRecipePage;
  pageLimits?: PageFetchLimits;
  modelId: string | undefined;
  callModel: ModelCall;
  log: ExtractionLog;
}): Promise<ExtractionJob> {
  const sourceUrl = input.job.sourceUrl;
  if (!sourceUrl) {
    input.log("link job has no page", { jobId: input.job.id });
    const failed = failJob(input.job, PAGE_BLOCKED_MESSAGE);
    await input.store.saveJob(input.caller, failed);
    return failed;
  }
  const limits = input.pageLimits ?? pageFetchLimitsFromEnv();
  const fetchPage = input.fetchPage ?? fetchRecipePage;
  let page: { url: string; html: string };
  try {
    page = await fetchPage({ url: sourceUrl, limits });
  } catch (error) {
    const reason: PageFetchRefusal =
      error instanceof PageFetchError ? error.reason : "unreadable";
    // Only the site is logged. The path and query of a shared link can carry a
    // token (a share key, a session id) and belong to the cook, not to our logs.
    input.log("extraction page fetch failed", {
      jobId: input.job.id,
      site: siteForLog(sourceUrl),
      reason,
    });
    const failed = failJob(input.job, pageFailureMessage(reason));
    await input.store.saveJob(input.caller, failed);
    return failed;
  }

  const published = recipeFromPage(page.html);
  if (published) {
    input.log("extraction read the page's own recipe", { jobId: input.job.id, site: siteForLog(page.url) });
    const done = finishJob(input.job, draftFromModel(published, input.job));
    await input.store.saveJob(input.caller, done);
    return done;
  }

  const text = textFromHtml(page.html, limits.maxChars);
  if (text.length < 200) {
    input.log("extraction page has too little text", { jobId: input.job.id, site: siteForLog(page.url) });
    const failed = failJob(input.job, PAGE_NO_RECIPE_MESSAGE);
    await input.store.saveJob(input.caller, failed);
    return failed;
  }
  return runExtractionJob({
    store: input.store,
    caller: input.caller,
    job: input.job,
    source: { kind: "page", text, url: page.url },
    modelId: input.modelId,
    callModel: input.callModel,
    log: input.log,
  });
}
