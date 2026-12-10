import { recipeSchema, type Recipe } from "@mama/shared";
import { describe, expect, it } from "vitest";

import { findRecipesByName, ingredientTokens, matchSavedRecipes } from "./ingredients";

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

  it("reads the names a cook writes for the same thing as one", () => {
    expect(ingredientTokens('תפו"א')).toEqual(ingredientTokens("תפוחי אדמה"));
    expect(ingredientTokens("תפו״א")).toEqual(ingredientTokens("תפוח אדמה"));
    expect(ingredientTokens("גמבה")).toEqual(ingredientTokens("פלפל אדום"));
    expect(ingredientTokens("פטרוסיליה")).toEqual(ingredientTokens("פטרוזיליה"));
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

describe("matching a more precise name", () => {
  it("meets a recipe's plain name from the cook's more precise one", () => {
    const [match] = matchSavedRecipes([shakshuka], ["עגבניות שרי", "שמן זית"]);
    expect(match?.matchedIngredients).toEqual(["עגבניות", "שמן זית"]);
  });

  it("still keeps oil apart from cream in both directions", () => {
    expect(matchSavedRecipes([cake], ["שמן זית"])).toEqual([]);
  });

  it("finds a recipe written with an abbreviation", () => {
    const fries = recipe("r4", "צ'יפס", ['תפו"א', "שמן"]);
    expect(matchSavedRecipes([fries], ["תפוחי אדמה"]).map((match) => match.recipeId)).toEqual(["r4"]);
  });
});

describe("findRecipesByName", () => {
  const grandma = recipe("r5", "עוגת שמרים של סבתא", ["קמח", "שמרים"]);
  const cheesecake = recipe("r6", "עוגת גבינה", ["גבינה", "ביצים"]);

  it("finds a recipe from what the cook calls it, with prefixes and construct forms", () => {
    const found = findRecipesByName([shakshuka, grandma, cheesecake], "איך מכינים את העוגה של סבתא?");
    expect(found[0]).toEqual({ recipeId: "r5", title: "עוגת שמרים של סבתא" });
    expect(found.map((match) => match.recipeId)).toEqual(["r5", "r6"]);
  });

  it("ranks the title that shares more words first", () => {
    const found = findRecipesByName([grandma, cheesecake], "עוגת גבינה");
    expect(found.map((match) => match.recipeId)).toEqual(["r6", "r5"]);
  });

  it("does not match on question words or 'של' alone", () => {
    expect(findRecipesByName([grandma, shakshuka], "מה של שלי?")).toEqual([]);
    expect(findRecipesByName([shakshuka], "פיצה")).toEqual([]);
  });

  it("finds a name glued to a prefix", () => {
    expect(findRecipesByName([shakshuka], "ושקשוקה").map((match) => match.recipeId)).toEqual(["r1"]);
  });
});
