import type { Recipe, SavedRecipeMatch } from "@mama/shared";

const FINAL_LETTERS: Record<string, string> = { ך: "כ", ם: "מ", ן: "נ", ף: "פ", ץ: "צ" };

/**
 * A crude Hebrew stem, applied the same way to both sides of a comparison.
 * It only has to make "ביצה" meet "ביצים" and "עגבניה" meet "עגבניות". It is
 * not a morphological analyzer, and it never cuts a word below two letters.
 */
function stem(token: string): string {
  let word = token;
  for (const suffix of ["ימ", "ות"]) {
    if (word.length - suffix.length >= 2 && word.endsWith(suffix)) {
      word = word.slice(0, -suffix.length);
      break;
    }
  }
  for (const suffix of ["ה", "י"]) {
    if (word.length - suffix.length >= 3 && word.endsWith(suffix)) {
      word = word.slice(0, -suffix.length);
    }
  }
  return word;
}

/** Words of an ingredient name, without niqqud, final letters, or punctuation. */
export function ingredientTokens(name: string): string[] {
  return name
    .replace(/[֑-ׇ]/g, "")
    .replace(/[ךםןףץ]/g, (letter) => FINAL_LETTERS[letter] ?? letter)
    // Full spelling doubles a yod or vav: "עגבנייה" is "עגבניה".
    .replace(/(י|ו)\1+/g, "$1")
    .toLocaleLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter((token) => token.length > 0)
    .map(stem);
}

/**
 * A query matches an ingredient when every query word is one of its words.
 * Whole words, so "שמן" matches "שמן זית" and not "שמנת".
 */
function matches(query: readonly string[], ingredient: readonly string[]): boolean {
  return query.length > 0 && query.every((token) => ingredient.includes(token));
}

/** Assumed to be in every kitchen. Compared as the whole name, so "פלפל אדום" is not a staple. */
const PANTRY_STAPLES = ["מלח", "פלפל", "פלפל שחור", "מים", "שמן", "סוכר"].map((name) =>
  ingredientTokens(name).join(" "),
);

function isStaple(tokens: readonly string[]): boolean {
  return PANTRY_STAPLES.includes(tokens.join(" "));
}

export const MAX_SAVED_MATCHES = 8;

/**
 * Saved recipes that use at least one of the cook's ingredients, fewest
 * missing first. Deterministic on purpose: the model chooses what to pass in
 * and how to explain it, and the code decides what matched.
 */
export function matchSavedRecipes(
  recipes: readonly Recipe[],
  have: readonly string[],
  options: { maxMissing?: number; limit?: number } = {},
): SavedRecipeMatch[] {
  const queries = have.map(ingredientTokens).filter((tokens) => tokens.length > 0);
  const limit = options.limit ?? MAX_SAVED_MATCHES;
  return recipes
    .map((recipe) => {
      const matched: string[] = [];
      const missing: string[] = [];
      for (const ingredient of recipe.ingredients) {
        const tokens = ingredientTokens(ingredient.name);
        if (queries.some((query) => matches(query, tokens))) {
          matched.push(ingredient.name);
        } else if (!isStaple(tokens)) {
          missing.push(ingredient.name);
        }
      }
      return {
        recipeId: recipe.id,
        title: recipe.title,
        matchedIngredients: matched,
        missingIngredients: missing,
      };
    })
    .filter((match) => match.matchedIngredients.length > 0)
    .filter((match) =>
      options.maxMissing === undefined ? true : match.missingIngredients.length <= options.maxMissing,
    )
    .sort(
      (left, right) =>
        left.missingIngredients.length - right.missingIngredients.length ||
        right.matchedIngredients.length - left.matchedIngredients.length ||
        left.title.localeCompare(right.title, "he"),
    )
    .slice(0, limit);
}
