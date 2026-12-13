import {
  createSearchEventParser,
  type ChatTurn,
  type SearchEvent,
  type SearchOutcome,
  type SearchResult,
  type SearchToolName,
} from "@mama/shared";
import { fetch } from "expo/fetch";

import { ApiError, apiBaseUrl } from "./library";

/** Same budget as the server's agent (ADR-024). */
export const SEARCH_STREAM_TIMEOUT_MS = 45_000;

/** What the chat shows while a tool runs. The server sends tool names only. */
export const SEARCH_TOOL_LABELS: Record<SearchToolName, string> = {
  findSavedRecipes: "מחפשת במתכונים ששמרתם…",
  findSavedRecipesByName: "מחפשת את המתכון לפי השם…",
  getSavedRecipe: "קוראת את המתכון…",
  searchWebRecipes: "מחפשת מתכונים ברשת…",
};

/** The slice of fetch the stream client needs. expo/fetch in the app, a fake in tests. */
export type StreamFetch = (
  url: string,
  init: { method: string; headers: Record<string, string>; body: string; signal: AbortSignal },
) => Promise<{ ok: boolean; status: number; body: ReadableStream<Uint8Array> | null; json(): Promise<unknown> }>;

export type StreamedResult = SearchResult & { outcome: SearchOutcome };

/**
 * Asks Mama over POST /v1/search/stream (ADR-029). Calls onEvent for every
 * event in order, and resolves with the result event, which replaces any
 * streamed text. An error event rejects with its Hebrew sentence (as a 502,
 * so searchErrorMessage shows it). The caller's abort and the 45s timeout are
 * combined with AbortSignal.any. Uses expo/fetch, the fetch on React Native
 * that exposes a readable body; no EventSource polyfill and no AI SDK.
 */
export async function askMamaStream(
  token: string,
  query: string,
  history: readonly ChatTurn[],
  options: {
    onEvent?: (event: SearchEvent) => void;
    signal?: AbortSignal;
    fetchImpl?: StreamFetch;
    timeoutMs?: number;
  } = {},
): Promise<StreamedResult> {
  const base = apiBaseUrl();
  if (!base) {
    throw new ApiError(0, "missing-api-url");
  }
  const timeout = AbortSignal.timeout(options.timeoutMs ?? SEARCH_STREAM_TIMEOUT_MS);
  const signal = options.signal ? AbortSignal.any([options.signal, timeout]) : timeout;
  const fetchImpl = options.fetchImpl ?? (fetch as unknown as StreamFetch);
  const response = await fetchImpl(`${base}/v1/search/stream`, {
    method: "POST",
    headers: {
      authorization: `Bearer ${token}`,
      "content-type": "application/json",
      accept: "text/event-stream",
    },
    body: JSON.stringify({ query, history }),
    signal,
  });
  if (!response.ok || !response.body) {
    const payload = (await response.json().catch(() => ({}))) as { error?: string };
    throw new ApiError(response.status, payload.error ?? "request-failed");
  }
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  const parse = createSearchEventParser();
  try {
    for (;;) {
      const { done, value } = await reader.read();
      const events = parse(done ? decoder.decode() : decoder.decode(value, { stream: true }));
      for (const event of events) {
        options.onEvent?.(event);
        if (event.type === "result") {
          return event.result;
        }
        if (event.type === "error") {
          throw new ApiError(502, event.message);
        }
      }
      if (done) {
        throw new ApiError(500, "stream-ended");
      }
    }
  } finally {
    await reader.cancel().catch(() => {});
  }
}

/** What the pending bubble shows while a stream runs. */
export type StreamView = { tool: SearchToolName | null; text: string; result: StreamedResult | null };

export const EMPTY_STREAM_VIEW: StreamView = { tool: null, text: "", result: null };

/**
 * Folds one event into the pending bubble. A new status:start clears any
 * streamed preamble ("רגע, אני בודקת…"), text appends, and the result
 * replaces the streamed text with its authoritative, scrubbed answer.
 */
export function applySearchEvent(view: StreamView, event: SearchEvent): StreamView {
  switch (event.type) {
    case "status":
      return event.phase === "start" ? { ...view, tool: event.tool, text: "" } : { ...view, tool: null };
    case "text":
      return { ...view, text: view.text + event.delta };
    case "result":
      return { tool: null, text: event.result.answer, result: event.result };
    case "error":
      return { ...view, tool: null };
  }
}

/** The line under "מאמא חושבת…": the running tool's Hebrew label, if any. */
export function streamLabel(view: StreamView): string | null {
  return view.tool ? SEARCH_TOOL_LABELS[view.tool] : null;
}
