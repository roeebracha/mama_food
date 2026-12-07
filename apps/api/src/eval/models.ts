/**
 * Ids checked against the AI Gateway catalog when the eval script was written.
 * `extract:one` may use the first of these only when EXTRACTION_MODEL is empty.
 * The HTTP request path does not. Do not add an id here without an eval.
 * An empty EXTRACTION_EVAL_MODELS means this list. Copying .env.local.example
 * leaves that variable blank on purpose.
 */
export const EVAL_DEFAULT_MODELS = [
  "google/gemini-3.5-flash",
  "openai/gpt-4.1",
  "anthropic/claude-haiku-4.5",
] as const;

export function evalModelList(raw: string | undefined): string[] {
  const models = (raw ?? "")
    .split(",")
    .map((model) => model.trim())
    .filter((model) => model.length > 0);
  if (models.length === 0) {
    return [...EVAL_DEFAULT_MODELS];
  }
  return models;
}

/** Local one-photo command. Empty EXTRACTION_MODEL uses the first eval default. */
export function modelIdForOneShot(env: { EXTRACTION_MODEL?: string }): string {
  const chosen = env.EXTRACTION_MODEL?.trim();
  if (chosen) {
    return chosen;
  }
  return EVAL_DEFAULT_MODELS[0];
}
