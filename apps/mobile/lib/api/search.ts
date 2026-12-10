import { searchResultSchema, type ChatTurn, type SearchResult } from "@mama/shared";
import { z } from "zod";

import { ApiError, apiJson } from "./library";

const searchBody = z.object({ result: searchResultSchema });

export const SEARCH_UNAVAILABLE_MESSAGE = "מאמא עוד לא מוכנה לשיחה. נסו שוב מאוחר יותר.";
export const SEARCH_GENERIC_MESSAGE = "משהו השתבש. נסו לשאול שוב.";

/**
 * Asks the search agent on the server, with the earlier turns of the thread.
 * The phone never calls a model itself (ADR-006, ADR-024).
 */
export async function askMama(
  token: string,
  query: string,
  history: readonly ChatTurn[] = [],
  fetchImpl?: typeof fetch,
): Promise<SearchResult> {
  const body = await apiJson<unknown>("/v1/search", token, { method: "POST", body: { query, history } }, fetchImpl);
  return searchBody.parse(body).result;
}

/**
 * The sentence the chat shows when a search fails. A 502 already carries a
 * Hebrew sentence from the server. Anything else gets a generic one, so a
 * provider message never reaches the screen.
 */
export function searchErrorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.status === 0 || error.status === 503) {
      return SEARCH_UNAVAILABLE_MESSAGE;
    }
    if (error.status === 502 && /[֐-׿]/.test(error.message)) {
      return error.message;
    }
  }
  return SEARCH_GENERIC_MESSAGE;
}
