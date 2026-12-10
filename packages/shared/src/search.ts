import { z } from "zod";

/** What the cook typed: a free question, or the ingredients they have at home. */
export const searchRequestSchema = z.object({
  query: z.string().trim().min(1).max(500),
});

/**
 * A saved recipe Mama points to. From an ingredient search it lists what
 * matched and what is missing. A recipe she found by name or read has both
 * lists empty: an ingredient match always has at least one matched name.
 */
export const savedRecipeMatchSchema = z.object({
  recipeId: z.string().min(1),
  title: z.string().min(1),
  matchedIngredients: z.array(z.string().min(1)),
  /** Ingredients the recipe needs that the cook did not list. Pantry staples are left out. */
  missingIngredients: z.array(z.string().min(1)),
});

/** A recipe page found on the web. The app opens the link; it does not import it yet. */
export const webRecipeSchema = z.object({
  title: z.string().min(1),
  url: z.url(),
  snippet: z.string(),
});

/**
 * The cards come from tool results, not from the model's text, so a recipe id
 * or a URL cannot be invented. `answer` is a short Hebrew summary.
 */
export const searchResultSchema = z.object({
  answer: z.string(),
  savedRecipes: z.array(savedRecipeMatchSchema),
  webRecipes: z.array(webRecipeSchema),
});

export type SearchRequest = z.infer<typeof searchRequestSchema>;
export type SavedRecipeMatch = z.infer<typeof savedRecipeMatchSchema>;
export type WebRecipe = z.infer<typeof webRecipeSchema>;
export type SearchResult = z.infer<typeof searchResultSchema>;
