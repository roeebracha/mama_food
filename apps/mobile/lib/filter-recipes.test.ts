import { mockRecipes } from "@mama/shared";
import { describe, expect, it } from "vitest";

import { filterRecipes } from "./filter-recipes";

describe("filterRecipes", () => {
  it("returns every recipe for an empty query and no category", () => {
    expect(filterRecipes(mockRecipes, "   ", null)).toHaveLength(mockRecipes.length);
  });

  it("matches a title, an ingredient, and a tag", () => {
    expect(filterRecipes(mockRecipes, "שקשוקה", null).map((recipe) => recipe.id)).toEqual([
      "rec-shakshuka",
    ]);
    expect(filterRecipes(mockRecipes, "טחינה", null).map((recipe) => recipe.id).sort()).toEqual([
      "rec-hummus",
      "rec-sabich",
    ]);
    expect(filterRecipes(mockRecipes, "חנוכה", null).map((recipe) => recipe.id)).toEqual([
      "rec-latkes",
    ]);
  });

  it("filters by category and still searches inside that category", () => {
    const grandma = filterRecipes(mockRecipes, "", "cat-grandma");
    expect(grandma.length).toBeGreaterThan(0);
    expect(grandma.every((recipe) => recipe.categoryIds.includes("cat-grandma"))).toBe(true);
    expect(filterRecipes(mockRecipes, "דבש", "cat-grandma").map((recipe) => recipe.id)).toEqual([
      "rec-honey-cake",
    ]);
  });

  it("returns nothing when nothing matches", () => {
    expect(filterRecipes(mockRecipes, "פיצה עם אננס", null)).toEqual([]);
  });

  it("sorts newer updates first", () => {
    const [first] = filterRecipes(mockRecipes, "", null);
    const newest = [...mockRecipes].sort((left, right) =>
      left.updatedAt < right.updatedAt ? 1 : -1,
    )[0];
    expect(first?.id).toBe(newest?.id);
  });
});
