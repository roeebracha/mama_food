import { z } from "zod";

/** Earlier turns sent with a question: three questions and their answers. */
export const CHAT_HISTORY_MAX_TURNS = 6;
/** One turn's text. A longer answer is cut by the phone before it is sent. */
export const CHAT_HISTORY_MAX_TURN_CHARS = 500;
/**
 * All the history's text together, so a request stays small and cheap. Below
 * turns times turn length on purpose: three short questions and answers fit,
 * six full-length turns do not.
 */
export const CHAT_HISTORY_MAX_CHARS = 2000;

/**
 * One earlier turn of the thread, as the cook saw it. The server keeps no
 * history (ADR-024): the phone sends it, so it is the cook's own text and
 * gets no more trust than the question.
 */
export const chatTurnSchema = z.object({
  role: z.enum(["cook", "mama"]),
  text: z.string().trim().min(1).max(CHAT_HISTORY_MAX_TURN_CHARS),
});

/**
 * What the cook typed: a free question, or the ingredients they have at home,
 * with the turns before it so a follow-up ("ובלי בצל?") has its context.
 * Oldest turn first. Over a limit is rejected, not trimmed: the phone trims.
 */
export const searchRequestSchema = z.object({
  query: z.string().trim().min(1).max(500),
  history: z
    .array(chatTurnSchema)
    .max(CHAT_HISTORY_MAX_TURNS)
    .default([])
    .refine((turns) => turns.reduce((total, turn) => total + turn.text.length, 0) <= CHAT_HISTORY_MAX_CHARS, {
      message: "history is too long",
    }),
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

export type ChatTurn = z.infer<typeof chatTurnSchema>;
export type SearchRequest = z.infer<typeof searchRequestSchema>;
export type SavedRecipeMatch = z.infer<typeof savedRecipeMatchSchema>;
export type WebRecipe = z.infer<typeof webRecipeSchema>;
export type SearchResult = z.infer<typeof searchResultSchema>;
