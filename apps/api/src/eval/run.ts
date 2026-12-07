import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";

import { draftFromModel } from "../extraction/draft";
import { extractWithUsage } from "../extraction/gateway";
import { extractionModelTimeoutMs } from "../extraction/limits";
import { evalModelList } from "./models";
import { mediaTypeForPhoto } from "./photo-file";
import { scoreExtraction, type ExpectedRecipe } from "./score";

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
  const models = evalModelList(process.env.EXTRACTION_EVAL_MODELS);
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
    const mediaType = mediaTypeForPhoto(name);
    const expectedPath = path.join(path.dirname(dir), "expected", `${path.parse(name).name}.json`);
    const expected = await readExpected(expectedPath);
    for (const modelId of models) {
      const started = Date.now();
      try {
        const result = await extractWithUsage({
          modelId,
          bytes,
          sourceType: "photo",
          mediaType,
          abortSignal: AbortSignal.timeout(extractionModelTimeoutMs()),
        });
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

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  void main();
}
