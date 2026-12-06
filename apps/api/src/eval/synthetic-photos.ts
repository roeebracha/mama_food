import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

import { renderRecipeJpeg } from "./render-recipe-card";
import { expectedFor, SYNTHETIC_RECIPES } from "./synthetic-recipes";

const here = path.dirname(fileURLToPath(import.meta.url));
const apiRoot = path.resolve(here, "../..");

async function writeSet(photoDir: string, expectedDir: string): Promise<void> {
  await mkdir(photoDir, { recursive: true });
  await mkdir(expectedDir, { recursive: true });
  for (const recipe of SYNTHETIC_RECIPES) {
    await writeFile(path.join(photoDir, recipe.fileName), renderRecipeJpeg(recipe));
    const expectedName = `${path.parse(recipe.fileName).name}.json`;
    await writeFile(
      path.join(expectedDir, expectedName),
      `${JSON.stringify(expectedFor(recipe), null, 2)}\n`,
    );
  }
}

export async function writeSyntheticPhotos(): Promise<void> {
  await writeSet(path.join(here, "fixtures"), path.join(here, "expected"));
  await writeSet(path.join(apiRoot, "eval/photos"), path.join(apiRoot, "eval/expected"));
}

async function main(): Promise<void> {
  await writeSyntheticPhotos();
  console.log(`Wrote ${SYNTHETIC_RECIPES.length} synthetic Hebrew recipe photos.`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  void main();
}
