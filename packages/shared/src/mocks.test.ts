import { describe, expect, it } from "vitest";

import { categorySchema } from "./category";
import { recipeSchema } from "./recipe";
import { mockCategories } from "./mocks/categories";
import { mockRecipes } from "./mocks/recipes";

describe("Hebrew fixtures", () => {
  it("parses every category and includes של סבתא", () => {
    for (const category of mockCategories) {
      expect(categorySchema.parse(category)).toEqual(category);
    }
    expect(mockCategories.map((category) => category.name)).toContain("של סבתא");
    expect(mockCategories.length).toBeGreaterThanOrEqual(5);
    expect(mockCategories.length).toBeLessThanOrEqual(6);
  });

  it("parses 8 to 12 recipes whose categories exist", () => {
    expect(mockRecipes.length).toBeGreaterThanOrEqual(8);
    expect(mockRecipes.length).toBeLessThanOrEqual(12);
    const categoryIds = new Set(mockCategories.map((category) => category.id));
    for (const recipe of mockRecipes) {
      expect(recipeSchema.parse(recipe)).toEqual(recipe);
      expect(recipe.title.trim().length).toBeGreaterThan(0);
      expect(recipe.steps.length).toBeGreaterThan(0);
      for (const categoryId of recipe.categoryIds) {
        expect(categoryIds.has(categoryId)).toBe(true);
      }
    }
  });

  it("round-trips through JSON", () => {
    const restored = JSON.parse(JSON.stringify(mockRecipes)) as unknown;
    expect(restored).toEqual(mockRecipes.map((recipe) => recipeSchema.parse(recipe)));
  });

  it("covers handwritten notes, screenshots, photos, and a manual recipe", () => {
    const sources = new Set(mockRecipes.map((recipe) => recipe.sourceType));
    expect(sources.has("handwritten")).toBe(true);
    expect(sources.has("screenshot")).toBe(true);
    expect(sources.has("photo")).toBe(true);
    expect(sources.has("manual")).toBe(true);
  });
});
