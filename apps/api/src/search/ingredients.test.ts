import { recipeSchema, type Recipe } from "@mama/shared";
import { describe, expect, it } from "vitest";

import { ingredientTokens, matchSavedRecipes } from "./ingredients";

function recipe(id: string, title: string, names: string[]): Recipe {
  const now = "2026-12-08T08:00:00.000Z";
  return recipeSchema.parse({
    id,
    title,
    servings: null,
    prepTimeMinutes: null,
    cookTimeMinutes: null,
    categoryIds: [],
    tags: [],
    sourceType: "manual",
    originalImages: [],
    notes: null,
    createdAt: now,
    updatedAt: now,
    ingredients: names.map((name, index) => ({
      id: `${id}-${index}`,
      quantity: null,
      unit: null,
      name,
      note: null,
    })),
    steps: [{ id: `${id}-s`, order: 1, text: "לבשל." }],
  });
}

const shakshuka = recipe("r1", "שקשוקה", ["ביצים", "עגבניות", "בצל", "שמן זית", "מלח"]);
const cake = recipe("r2", "עוגת שמנת", ["שמנת", "ביצה", "קמח", "סוכר"]);
const salad = recipe("r3", "סלט ירקות", ["עגבנייה", "מלפפון", "פלפל אדום", "מלח"]);

describe("ingredient tokens", () => {
  it("meets singular and plural, and ignores niqqud and final letters", () => {
    expect(ingredientTokens("ביצה")).toEqual(ingredientTokens("ביצים"));
    expect(ingredientTokens("עגבניה")).toEqual(ingredientTokens("עגבניות"));
    expect(ingredientTokens("בָּצָל")).toEqual(ingredientTokens("בצלים"));
  });

  it("keeps short words whole", () => {
    expect(ingredientTokens("מים")).toEqual(["מימ"]);
  });
});

describe("matchSavedRecipes", () => {
  it("puts the recipe with the fewest missing ingredients first", () => {
    const matches = matchSavedRecipes([cake, shakshuka, salad], ["ביצה", "עגבניה", "בצל"]);
    expect(matches.map((match) => match.title)).toEqual(["שקשוקה", "סלט ירקות", "עוגת שמנת"]);
    expect(matches[0]).toEqual({
      recipeId: "r1",
      title: "שקשוקה",
      matchedIngredients: ["ביצים", "עגבניות", "בצל"],
      missingIngredients: ["שמן זית"],
    });
  });

  it("matches whole words, so oil is not cream", () => {
    const matches = matchSavedRecipes([cake], ["שמן"]);
    expect(matches).toEqual([]);
  });

  it("does not count a staple as missing, but a bell pepper is not a staple", () => {
    const [match] = matchSavedRecipes([salad], ["עגבניות", "מלפפון"]);
    expect(match?.missingIngredients).toEqual(["פלפל אדום"]);
  });

  it("drops recipes over maxMissing and those with no match", () => {
    const matches = matchSavedRecipes([cake, shakshuka, salad], ["ביצים"], { maxMissing: 2 });
    expect(matches.map((match) => match.recipeId)).toEqual(["r2"]);
  });
});
