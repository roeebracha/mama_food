/**
 * The server variables an extraction job needs. Names only: a value is never
 * read into a message, a log line, or a job.
 */
type Env = Record<string, string | undefined>;

export type ExtractionEnvName = "EXTRACTION_MODEL" | "AI_GATEWAY_API_KEY";

export type ExtractionConfigProblem = {
  name: ExtractionEnvName;
  /** Why the variable matters, for the log line. */
  detail: string;
};

function isSet(value: string | undefined): boolean {
  return typeof value === "string" && value.trim() !== "";
}

/**
 * What is missing for extraction to run. `EXTRACTION_MODEL` is always needed.
 * `AI_GATEWAY_API_KEY` is needed everywhere except a Vercel deployment, where
 * the AI SDK falls back to the deployment's OIDC token (ADR-028).
 */
export function extractionConfigProblems(env: Env = process.env): ExtractionConfigProblem[] {
  const problems: ExtractionConfigProblem[] = [];
  if (!isSet(env.EXTRACTION_MODEL)) {
    problems.push({
      name: "EXTRACTION_MODEL",
      detail: "gateway model id, for example google/gemini-3.5-flash; every extraction fails without it",
    });
  }
  if (!isSet(env.AI_GATEWAY_API_KEY) && !isSet(env.VERCEL)) {
    problems.push({
      name: "AI_GATEWAY_API_KEY",
      detail:
        "AI Gateway key; outside Vercel there is no OIDC token to fall back on, so every model call fails with an authentication error",
    });
  }
  return problems;
}

/** Whether the gateway key is present. A boolean only, for a failure line. */
export function hasGatewayKey(env: Env = process.env): boolean {
  return isSet(env.AI_GATEWAY_API_KEY);
}

let reported = false;

/**
 * One warning per process at startup, naming each missing variable. It does
 * not stop the server: sign-in, recipes and search do not need the model.
 */
export function reportExtractionConfig(
  env: Env = process.env,
  warn: (message: string) => void = (message) => console.warn(message),
): ExtractionConfigProblem[] {
  const problems = extractionConfigProblems(env);
  for (const problem of problems) {
    warn(`extraction config: ${problem.name} is not set (${problem.detail})`);
  }
  if (problems.length === 0 && !isSet(env.AI_GATEWAY_API_KEY)) {
    warn(
      "extraction config: AI_GATEWAY_API_KEY is not set; relying on the Vercel OIDC token (ADR-028)",
    );
  }
  return problems;
}

/** Runs `reportExtractionConfig` once per process, for the app factory. */
export function reportExtractionConfigOnce(env: Env = process.env): void {
  if (reported) {
    return;
  }
  reported = true;
  reportExtractionConfig(env);
}

/** Test hook. */
export function resetExtractionConfigReport(): void {
  reported = false;
}
