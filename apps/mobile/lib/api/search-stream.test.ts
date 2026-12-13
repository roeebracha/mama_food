import { encodeSearchEvent, type SearchEvent } from "@mama/shared";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("expo/fetch", () => ({ fetch: vi.fn(() => Promise.reject(new Error("tests inject fetch"))) }));

import { ApiError } from "./library";
import { searchErrorMessage } from "./search";
import {
  applySearchEvent,
  askMamaStream,
  EMPTY_STREAM_VIEW,
  SEARCH_TOOL_LABELS,
  streamLabel,
  type StreamFetch,
} from "./search-stream";

const result: SearchEvent = {
  type: "result",
  result: { answer: "נסו שקשוקה.", savedRecipes: [], webRecipes: [], outcome: "no-match" },
};

function sse(chunks: string[]): ReadableStream<Uint8Array> {
  const encoder = new TextEncoder();
  return new ReadableStream({
    start(controller) {
      for (const chunk of chunks) {
        controller.enqueue(encoder.encode(chunk));
      }
      controller.close();
    },
  });
}

function fakeFetch(body: ReadableStream<Uint8Array> | null, status = 200, json: unknown = {}) {
  return vi.fn<StreamFetch>(async () => ({ ok: status < 400, status, body, json: async () => json }));
}

beforeEach(() => {
  process.env.EXPO_PUBLIC_API_URL = "https://api.test/";
});
afterEach(() => {
  delete process.env.EXPO_PUBLIC_API_URL;
});

describe("askMamaStream", () => {
  it("posts the question and history, hands every event over in order, and resolves with the result", async () => {
    const wire = [
      encodeSearchEvent({ type: "status", tool: "getSavedRecipe", phase: "start" }),
      encodeSearchEvent({ type: "text", delta: "נסו " }),
      encodeSearchEvent(result),
    ].join("");
    // Split mid-frame and mid-character to prove the decoder and parser hold partial input.
    const bytes = new TextEncoder().encode(wire);
    const fetchImpl = vi.fn<StreamFetch>(async () => ({
      ok: true,
      status: 200,
      json: async () => ({}),
      body: new ReadableStream({
        start(controller) {
          for (let index = 0; index < bytes.length; index += 5) {
            controller.enqueue(bytes.slice(index, index + 5));
          }
          controller.close();
        },
      }),
    }));
    const seen: SearchEvent[] = [];
    const history = [
      { role: "cook" as const, text: "יש לי ביצים" },
      { role: "mama" as const, text: "נסו שקשוקה." },
    ];
    const answer = await askMamaStream("tok", "ובלי בצל?", history, { fetchImpl, onEvent: (event) => seen.push(event) });
    expect(answer).toEqual(result.type === "result" ? result.result : null);
    expect(seen.map((event) => event.type)).toEqual(["status", "text", "result"]);
    const [url, init] = fetchImpl.mock.calls[0]!;
    expect(url).toBe("https://api.test/v1/search/stream");
    expect(init.headers.authorization).toBe("Bearer tok");
    expect(JSON.parse(init.body)).toEqual({ query: "ובלי בצל?", history });
  });

  it("rejects with the server's Hebrew sentence on an error event", async () => {
    const message = "החיפוש לא הצליח הפעם. נסו שוב.";
    const fetchImpl = fakeFetch(sse([encodeSearchEvent({ type: "error", message, retryable: true })]));
    const error = await askMamaStream("tok", "ביצים", [], { fetchImpl }).catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(ApiError);
    expect(searchErrorMessage(error)).toBe(message);
  });

  it("rejects with the HTTP status before the stream starts", async () => {
    const fetchImpl = fakeFetch(null, 503, { error: "search-unavailable" });
    await expect(askMamaStream("tok", "ביצים", [], { fetchImpl })).rejects.toMatchObject({ status: 503 });
  });

  it("rejects when the stream ends without a terminal event", async () => {
    const fetchImpl = fakeFetch(sse([encodeSearchEvent({ type: "text", delta: "נסו" })]));
    await expect(askMamaStream("tok", "ביצים", [], { fetchImpl })).rejects.toMatchObject({ status: 500 });
  });

  it("combines the caller's abort with the timeout into the request's signal", async () => {
    const controller = new AbortController();
    const fetchImpl = fakeFetch(sse([encodeSearchEvent(result)]));
    await askMamaStream("tok", "ביצים", [], { fetchImpl, signal: controller.signal });
    const signal = fetchImpl.mock.calls[0]![1].signal;
    expect(signal.aborted).toBe(false);
    controller.abort();
    expect(signal.aborted).toBe(true);
  });

  it("times out", async () => {
    const fetchImpl = vi.fn<StreamFetch>(
      (_url, init) =>
        new Promise((_resolve, reject) => init.signal.addEventListener("abort", () => reject(init.signal.reason))),
    );
    await expect(askMamaStream("tok", "ביצים", [], { fetchImpl, timeoutMs: 10 })).rejects.toBeTruthy();
  });
});

describe("the pending bubble", () => {
  it("clears a preamble on a new tool, appends text, and lets the result replace it", () => {
    let view = applySearchEvent(EMPTY_STREAM_VIEW, { type: "text", delta: "רגע, אני בודקת…" });
    view = applySearchEvent(view, { type: "status", tool: "findSavedRecipes", phase: "start" });
    expect(view.text).toBe("");
    expect(streamLabel(view)).toBe(SEARCH_TOOL_LABELS.findSavedRecipes);
    view = applySearchEvent(view, { type: "status", tool: "findSavedRecipes", phase: "end" });
    view = applySearchEvent(view, { type: "text", delta: "נסו שקשוקה. ראו https://x.co" });
    view = applySearchEvent(view, result);
    expect(view.text).toBe("נסו שקשוקה.");
    expect(streamLabel(view)).toBeNull();
  });

  it("has a Hebrew label for every tool", () => {
    for (const label of Object.values(SEARCH_TOOL_LABELS)) {
      expect(label).toMatch(/[\u0590-\u05FF]/);
    }
  });
});
