export const DEFAULT_EVAL_MODELS = [
  "google/gemini-3.5-flash",
  "openai/gpt-4.1",
  "anthropic/claude-haiku-4.5",
];

// An empty env value means "use the defaults". Copying .env.local.example
// leaves EXTRACTION_EVAL_MODELS blank on purpose.
export function evalModelList(raw: string | undefined): string[] {
  const configured = (raw ?? "")
    .split(",")
    .map((model) => model.trim())
    .filter((model) => model.length > 0);
  return configured.length > 0 ? configured : [...DEFAULT_EVAL_MODELS];
}
