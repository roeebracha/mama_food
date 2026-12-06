/**
 * Storage's download error. `code` is the Storage error name (`NoSuchKey`, …).
 * A missing object is also reported as HTTP 400 with message "Object not found",
 * or as legacy `not_found`. See the Storage error-code guide.
 */
export type StorageReadFailure = {
  message?: string;
  status?: number;
  statusCode?: string | number;
  code?: string;
};

export class RecipeImageReadError extends Error {
  readonly transient: boolean;

  constructor(cause: unknown, transient: boolean) {
    super("recipe-image-read-failed", { cause });
    this.name = "RecipeImageReadError";
    this.transient = transient;
  }
}

const NOT_FOUND_CODES = new Set(["nosuchkey", "not_found"]);

export function isMissingRecipeImage(error: StorageReadFailure): boolean {
  const code = (error.code ?? "").toLowerCase();
  const statusCode = String(error.statusCode ?? "").toLowerCase();
  if (NOT_FOUND_CODES.has(code) || NOT_FOUND_CODES.has(statusCode)) {
    return true;
  }
  if (error.status === 404 || statusCode === "404") {
    return true;
  }
  const message = error.message ?? "";
  return (
    /object not found/i.test(message) &&
    (error.status === 400 || error.status === 404 || error.status === undefined)
  );
}

const TRANSIENT_STATUSES = new Set([408, 429, 500, 502, 503, 504]);
const TRANSIENT_CODES = new Set([
  "databasetimeout",
  "database_timeout",
  "internalerror",
  "internal_server_error",
  "slowdown",
  "databaseerror",
]);

export function isTransientStorageFailure(error: StorageReadFailure): boolean {
  if (isMissingRecipeImage(error)) {
    return false;
  }
  if (error.status !== undefined && TRANSIENT_STATUSES.has(error.status)) {
    return true;
  }
  const code = (error.code ?? "").toLowerCase();
  if (TRANSIENT_CODES.has(code)) {
    return true;
  }
  return error.status === undefined && statusCodeBlank(error.statusCode) && code === "";
}

function statusCodeBlank(statusCode: string | number | undefined): boolean {
  return statusCode === undefined || statusCode === "";
}

export async function bytesFromStorageDownload(result: {
  data: { arrayBuffer: () => Promise<ArrayBuffer> } | null;
  error: StorageReadFailure | null;
}): Promise<Uint8Array | null> {
  if (result.error) {
    if (isMissingRecipeImage(result.error)) {
      return null;
    }
    throw new RecipeImageReadError(result.error, isTransientStorageFailure(result.error));
  }
  if (!result.data) {
    throw new RecipeImageReadError(new Error("empty recipe image download"), true);
  }
  return new Uint8Array(await result.data.arrayBuffer());
}
