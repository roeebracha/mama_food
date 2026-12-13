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
 * The earlier turns, oldest first: cook, mama, cook, mama… It starts with the
 * cook and ends with Mama, because the phone sends only answered questions
 * with their answers. Over a limit is rejected, not trimmed: the phone trims.
 */
export const chatHistorySchema = z
  .array(chatTurnSchema)
  .max(CHAT_HISTORY_MAX_TURNS)
  .refine((turns) => turns.reduce((total, turn) => total + turn.text.length, 0) <= CHAT_HISTORY_MAX_CHARS, {
    message: "history is too long",
  })
  .refine(
    (turns) =>
      turns.length % 2 === 0 && turns.every((turn, index) => turn.role === (index % 2 === 0 ? "cook" : "mama")),
    { message: "history must alternate cook and mama, starting with cook and ending with mama" },
  );

/**
 * What the cook typed: a free question, or the ingredients they have at home,
 * with the turns before it so a follow-up ("ובלי בצל?") has its context.
 */
export const searchRequestSchema = z.object({
  query: z.string().trim().min(1).max(500),
  history: chatHistorySchema.default([]),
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

/** The agent's four tools. The phone maps each one to a Hebrew label. */
export const searchToolNameSchema = z.enum(["findSavedRecipes", "findSavedRecipesByName", "getSavedRecipe", "searchWebRecipes"]);

/**
 * How a search ended, computed in code, not by the model (ADR-029):
 * found = at least one card; no-match = a search tool ran and returned no
 * cards, or a cap was hit with no finished answer; no-tool = the agent
 * answered without calling a tool.
 */
export const searchOutcomeSchema = z.enum(["found", "no-match", "no-tool"]);

/**
 * The cards come from tool results, not from the model's text, so a recipe id
 * or a URL cannot be invented. `answer` is a short Hebrew summary.
 * `outcome` is optional on the JSON route, so an older server or phone still parses.
 */
export const searchResultSchema = z.object({
  answer: z.string(),
  savedRecipes: z.array(savedRecipeMatchSchema),
  webRecipes: z.array(webRecipeSchema),
  outcome: searchOutcomeSchema.optional(),
});

/**
 * One event of POST /v1/search/stream, sent as `data: <json>\n\n` with no
 * named events (ADR-029). Exactly one terminal event ends a stream: result or
 * error. `result` is authoritative: it replaces any streamed text, and only
 * it carries cards. A new status:start clears a streamed preamble.
 */
export const searchEventSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("status"), tool: searchToolNameSchema, phase: z.enum(["start", "end"]) }),
  z.object({ type: z.literal("text"), delta: z.string() }),
  z.object({ type: z.literal("result"), result: searchResultSchema.extend({ outcome: searchOutcomeSchema }) }),
  z.object({ type: z.literal("error"), message: z.string().min(1), retryable: z.boolean() }),
]);

/** One SSE frame: a single data line and a blank line. */
export function encodeSearchEvent(event: SearchEvent): string {
  return `data: ${JSON.stringify(searchEventSchema.parse(event))}\n\n`;
}

/**
 * Reads SSE text in whatever chunks the network gives and returns the
 * complete events so far. A frame split across chunks waits for the rest.
 * Lines that are not `data:` (comments, keep-alives) are skipped; a frame
 * that fails the schema throws, so a broken server is an error, not silence.
 */
/** Largest unfinished SSE frame the client parser holds, in characters. */
export const SEARCH_STREAM_MAX_BUFFER_CHARS = 256 * 1024;

export function createSearchEventParser(): (chunk: string) => SearchEvent[] {
  let buffer = "";
  return (chunk) => {
    buffer += chunk.replace(/\r\n/g, "\n");
    const frames = buffer.split("\n\n");
    buffer = frames.pop() ?? "";
    if (buffer.length > SEARCH_STREAM_MAX_BUFFER_CHARS) {
      throw new Error("search stream frame is too large");
    }
    return frames.flatMap((frame) => {
      const data = frame
        .split("\n")
        .filter((line) => line.startsWith("data:"))
        .map((line) => line.slice(5).replace(/^ /, ""))
        .join("\n");
      return data === "" ? [] : [searchEventSchema.parse(JSON.parse(data))];
    });
  };
}

/** True for the events that end a stream. */
export function isTerminalSearchEvent(event: SearchEvent): boolean {
  return event.type === "result" || event.type === "error";
}

export type ChatTurn = z.infer<typeof chatTurnSchema>;
export type SearchRequest = z.infer<typeof searchRequestSchema>;
export type SavedRecipeMatch = z.infer<typeof savedRecipeMatchSchema>;
export type WebRecipe = z.infer<typeof webRecipeSchema>;
export type SearchResult = z.infer<typeof searchResultSchema>;
export type SearchToolName = z.infer<typeof searchToolNameSchema>;
export type SearchOutcome = z.infer<typeof searchOutcomeSchema>;
export type SearchEvent = z.infer<typeof searchEventSchema>;
