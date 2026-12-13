import { ZodError } from "zod";

import { hasGatewayKey } from "./config";

/**
 * Why a job failed, as an internal code. It goes to the server log next to the
 * job id. The cook sees one generic Hebrew sentence and never this code, so
 * no provider detail reaches the app.
 */
export type ExtractionFailureReason =
  | "model-not-configured"
  | "gateway-auth"
  | "gateway-rate-limit"
  | "model-not-found"
  | "model-timeout"
  | "bad-model-output"
  | "model-error";

export type ExtractionFailureDiagnostic = {
  jobId: string;
  reason: ExtractionFailureReason;
  /** Variable names only, never values. */
  missingEnv?: string[];
  /** Whether AI_GATEWAY_API_KEY exists. Tells a missing key from a rejected one. */
  gatewayKeyPresent?: boolean;
  errorName?: string;
  statusCode?: number;
};

type Env = Record<string, string | undefined>;

function chain(error: unknown): { name: string; statusCode?: number }[] {
  const links: { name: string; statusCode?: number }[] = [];
  let current: unknown = error;
  for (let depth = 0; depth < 5 && current && typeof current === "object"; depth += 1) {
    const name = "name" in current ? String(current.name) : "";
    const statusCode =
      "statusCode" in current && typeof current.statusCode === "number"
        ? current.statusCode
        : undefined;
    links.push(statusCode === undefined ? { name } : { name, statusCode });
    current = "cause" in current ? current.cause : undefined;
  }
  return links;
}

/** Sorts a failed model call into one reason. Looks at error names and status codes only. */
export function classifyModelFailure(error: unknown): ExtractionFailureReason {
  if (error instanceof ZodError) {
    return "bad-model-output";
  }
  const links = chain(error);
  const has = (names: string[], codes: number[]) =>
    links.some(
      (link) =>
        names.includes(link.name) || (link.statusCode !== undefined && codes.includes(link.statusCode)),
    );
  if (links.some((link) => link.name === "TimeoutError" || link.name === "AbortError")) {
    return "model-timeout";
  }
  if (has(["GatewayAuthenticationError"], [401])) {
    return "gateway-auth";
  }
  if (has(["GatewayRateLimitError"], [429])) {
    return "gateway-rate-limit";
  }
  if (has(["GatewayModelNotFoundError"], [404])) {
    return "model-not-found";
  }
  if (has(["GatewayTimeoutError"], [408, 504])) {
    return "model-timeout";
  }
  if (links.some((link) => link.name === "ZodError" || link.name === "AI_NoObjectGeneratedError")) {
    return "bad-model-output";
  }
  return "model-error";
}

export function failureDiagnostic(input: {
  jobId: string;
  reason: ExtractionFailureReason;
  error?: unknown;
  env?: Env;
}): ExtractionFailureDiagnostic {
  const env = input.env ?? process.env;
  const first = input.error === undefined ? undefined : chain(input.error)[0];
  const diagnostic: ExtractionFailureDiagnostic = { jobId: input.jobId, reason: input.reason };
  if (input.reason === "model-not-configured") {
    diagnostic.missingEnv = ["EXTRACTION_MODEL"];
  }
  if (input.reason === "model-not-configured" || input.reason === "gateway-auth") {
    diagnostic.gatewayKeyPresent = hasGatewayKey(env);
  }
  if (first?.name) {
    diagnostic.errorName = first.name;
  }
  if (first?.statusCode !== undefined) {
    diagnostic.statusCode = first.statusCode;
  }
  return diagnostic;
}

/** The one line the worker logs when a job fails. Variable names, a code, and the job id. */
export function failureLine(reason: ExtractionFailureReason): string {
  switch (reason) {
    case "model-not-configured":
      return "extraction failed: EXTRACTION_MODEL is not set";
    case "gateway-auth":
      return "extraction failed: AI Gateway rejected the credentials (check AI_GATEWAY_API_KEY)";
    case "gateway-rate-limit":
      return "extraction failed: AI Gateway rate limit";
    case "model-not-found":
      return "extraction failed: the gateway does not know the model in EXTRACTION_MODEL";
    case "model-timeout":
      return "extraction failed: the model call timed out";
    case "bad-model-output":
      return "extraction failed: the model output did not match the recipe schema";
    default:
      return "extraction failed: the model call errored";
  }
}
