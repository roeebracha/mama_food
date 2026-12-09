import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

import { draftFromModel } from "../extraction/draft";
import { extractWithUsage } from "../extraction/gateway";
import { evalModelList } from "./models";
import { draftFileName } from "./output";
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
  // Drafts land next to the photos, in a gitignored folder, so a person can
  // compare each one with its image.
  const outDir = path.join(path.dirname(dir), "output");
  await mkdir(outDir, { recursive: true });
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
        const result = await extractWithUsage({
          modelId,
          source: { kind: "image", bytes, mediaType },
          sourceType: "photo",
        });
        const draft = draftFromModel(result.output, {
          sourceType: "photo",
          imageRefs: [{ id: "eval", path: `users/eval/${name}` }],
          sourceUrl: null,
        });
        const draftFile = path.join(outDir, draftFileName(name, modelId));
        await writeFile(draftFile, `${JSON.stringify(draft, null, 2)}\n`);
        rows.push({
          photo: name,
          modelId,
          ok: true,
          latencyMs: Date.now() - started,
          inputTokens: result.inputTokens ?? null,
          outputTokens: result.outputTokens ?? null,
          draftFile,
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
