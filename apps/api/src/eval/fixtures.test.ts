import { readFile, readdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

import { expectedFor, SYNTHETIC_RECIPES } from "./synthetic-recipes";

const here = path.dirname(fileURLToPath(import.meta.url));
const fixturesDir = path.join(here, "fixtures");
const expectedDir = path.join(here, "expected");
const MAX_BYTES = 5 * 1024 * 1024;

describe("synthetic Hebrew recipe fixtures", () => {
  it("ships one jpeg under 5 MiB and a matching expected file for each card", async () => {
    expect(SYNTHETIC_RECIPES.length).toBeGreaterThanOrEqual(2);
    expect(SYNTHETIC_RECIPES.length).toBeLessThanOrEqual(3);
    const names = (await readdir(fixturesDir)).filter((name) => name.endsWith(".jpg")).sort();
    expect(names).toEqual(SYNTHETIC_RECIPES.map((recipe) => recipe.fileName).sort());
    for (const recipe of SYNTHETIC_RECIPES) {
      expect(recipe.title).toMatch(/[\u0590-\u05FF]/);
      expect(recipe.ingredients.length).toBeGreaterThanOrEqual(3);
      expect(recipe.steps.length).toBeGreaterThanOrEqual(2);
      const bytes = await readFile(path.join(fixturesDir, recipe.fileName));
      expect(bytes.subarray(0, 3)).toEqual(Buffer.from([0xff, 0xd8, 0xff]));
      expect(bytes.byteLength).toBeGreaterThan(5000);
      expect(bytes.byteLength).toBeLessThanOrEqual(MAX_BYTES);
      const expected = JSON.parse(await readFile(path.join(expectedDir, `${path.parse(recipe.fileName).name}.json`), "utf8"));
      expect(expected).toEqual(expectedFor(recipe));
    }
  });
});
