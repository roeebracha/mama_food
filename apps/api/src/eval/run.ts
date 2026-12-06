import { readdir, readFile } from "node:fs/promises";
import path from "node:path";

import { draftFromModel } from "../extraction/draft";
import { extractWithUsage } from "../extraction/gateway";
import { scoreExtraction, type ExpectedRecipe } from "./score";

const DEFAULT_MODELS = ["google/gemini-3.5-flash", "openai/gpt-4.1", "anthropic/claude-haiku-4.5"];

const imageExt = new Set([".jpg", ".jpeg", ".png", ".webp"]);

async function readExpected(file: string): Promise<ExpectedRecipe | null> {
  try {
    return JSON.parse(await readFile(file, "utf8")) as ExpectedRecipe;
  } catch {
    return null;
  }
}

async function main() {
  const dir = process.env.EXTRACTION_EVAL_DIR ?? "eval/photos";
  const models = (process.env.EXTRACTION_EVAL_MODELS ?? DEFAULT_MODELS.join(","))
    .split(",")
    .map((model) => model.trim())
    .filter((model) => model.length > 0);
  let names: string[];
  try {
    names = (await readdir(dir)).filter((name) => imageExt.has(path.extname(name).toLowerCase()));
  } catch {
    console.log(`No photo folder at ${dir}. Add images locally. They are not committed.`);
    process.exitCode = 1;
    return;
  }
  if (names.length === 0) {
    console.log(`No photos in ${dir}.`);
    process.exitCode = 1;
    return;
  }
  const rows: unknown[] = [];
  for (const name of names) {
    const bytes = new Uint8Array(await readFile(path.join(dir, name)));
    const ext = path.extname(name).toLowerCase();
    const mediaType = ext === ".png" ? "image/png" : ext === ".webp" ? "image/webp" : "image/jpeg";
    const expectedPath = path.join(path.dirname(dir), "expected", `${path.parse(name).name}.json`);
    const expected = await readExpected(expectedPath);
    for (const modelId of models) {
      const started = Date.now();
      try {
        const result = await extractWithUsage({ modelId, bytes, sourceType: "photo", mediaType });
        const draft = draftFromModel(result.output, "photo", [
          { id: "eval", path: `users/eval/${name}` },
        ]);
        rows.push({
          photo: name,
          modelId,
          ok: true,
          latencyMs: Date.now() - started,
          inputTokens: result.inputTokens ?? null,
          outputTokens: result.outputTokens ?? null,
          score: expected
            ? scoreExtraction(expected, {
                title: draft.title,
                ingredients: draft.ingredients,
                steps: draft.steps,
              })
            : null,
        });
      } catch (error) {
        rows.push({
          photo: name,
          modelId,
          ok: false,
          latencyMs: Date.now() - started,
          error: error instanceof Error ? error.message : "failed",
        });
      }
    }
  }
  console.log(JSON.stringify({ models, rows }, null, 2));
}

void main();
