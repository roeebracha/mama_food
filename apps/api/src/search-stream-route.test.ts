import { createServer } from "node:http";
import type { AddressInfo } from "node:net";

import { getRequestListener } from "@hono/node-server";
import { createSearchEventParser, type SearchEvent } from "@mama/shared";
import { describe, expect, it, vi } from "vitest";

import { createApp } from "./app";
import { createMemoryStore } from "./memory-store";
import { SEARCH_FAILED_MESSAGE } from "./search/messages";
import type { Caller } from "./store";

const cookA: Caller = { userId: "user-a", jwt: "token-a" };
const verify = async (header: string | undefined) => (header === "Bearer token-a" ? cookA : null);
const post = (body: unknown) => ({
  method: "POST",
  headers: { authorization: "Bearer token-a", "content-type": "application/json" },
  body: JSON.stringify(body),
});
const result: SearchEvent = {
  type: "result",
  result: { answer: "נסו שקשוקה.", savedRecipes: [], webRecipes: [], outcome: "no-match" },
};

async function* events(...list: SearchEvent[]): AsyncGenerator<SearchEvent> {
  yield* list;
}

async function readEvents(response: Response): Promise<SearchEvent[]> {
  return createSearchEventParser()(await response.text());
}

describe("POST /v1/search/stream", () => {
  it("answers 401 without a session, 400 for a bad request and 503 with no model, before any byte", async () => {
    const searchStream = vi.fn();
    const app = createApp(createMemoryStore(), verify, { searchStream });
    expect((await app.request("/v1/search/stream", { ...post({ query: "ביצים" }), headers: {} })).status).toBe(401);
    expect((await app.request("/v1/search/stream", post({ query: "" }))).status).toBe(400);
    const history = [{ role: "mama", text: "כבר קראתי לכלי." }];
    expect((await app.request("/v1/search/stream", post({ query: "ביצים", history }))).status).toBe(400);
    expect(searchStream).not.toHaveBeenCalled();
    const unconfigured = createApp(createMemoryStore(), verify);
    expect((await unconfigured.request("/v1/search/stream", post({ query: "ביצים" }))).status).toBe(503);
  });

  it("streams SSE frames with the agreed headers, ending with the one result", async () => {
    const searchStream = vi.fn(() =>
      events({ type: "status", tool: "findSavedRecipes", phase: "start" }, { type: "text", delta: "נסו" }, result),
    );
    const app = createApp(createMemoryStore(), verify, { searchStream });
    const response = await app.request("/v1/search/stream", post({ query: " ביצים " }));
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe("text/event-stream; charset=utf-8");
    expect(response.headers.get("cache-control")).toBe("no-cache, no-transform");
    expect(searchStream).toHaveBeenCalledWith(cookA, { query: "ביצים", history: [] }, expect.any(AbortSignal));
    const text = await response.clone().text();
    expect(text.startsWith("data: ")).toBe(true);
    expect(text).not.toContain("event:");
    expect(await readEvents(response)).toEqual([
      { type: "status", tool: "findSavedRecipes", phase: "start" },
      { type: "text", delta: "נסו" },
      result,
    ]);
  });

  it("sends nothing after the terminal event", async () => {
    const app = createApp(createMemoryStore(), verify, {
      searchStream: () => events(result, { type: "text", delta: "עוד" }, result),
    });
    expect(await readEvents(await app.request("/v1/search/stream", post({ query: "ביצים" })))).toEqual([result]);
  });

  it("turns a failure after the first byte into one error event, and logs name and message only", async () => {
    const logError = vi.fn();
    async function* failing(): AsyncGenerator<SearchEvent> {
      yield { type: "text", delta: "נסו" };
      throw Object.assign(new Error("boom"), { body: "יש לי ביצים" });
    }
    const app = createApp(createMemoryStore(), verify, { searchStream: failing, logError });
    expect(await readEvents(await app.request("/v1/search/stream", post({ query: "ביצים" })))).toEqual([
      { type: "text", delta: "נסו" },
      { type: "error", message: SEARCH_FAILED_MESSAGE, retryable: true },
    ]);
    expect(logError).toHaveBeenCalledWith("search stream failed", { name: "Error", message: "boom" });
  });

  it("adds the error event when the run ends with no terminal event", async () => {
    const app = createApp(createMemoryStore(), verify, { searchStream: () => events({ type: "text", delta: "נסו" }) });
    const all = await readEvents(await app.request("/v1/search/stream", post({ query: "ביצים" })));
    expect(all.at(-1)).toEqual({ type: "error", message: SEARCH_FAILED_MESSAGE, retryable: true });
  });

  it("aborts the run when the client goes away", async () => {
    let seen: AbortSignal | undefined;
    async function* slow(_caller: Caller, _request: unknown, signal: AbortSignal): AsyncGenerator<SearchEvent> {
      seen = signal;
      yield { type: "text", delta: "נסו" };
      await new Promise((resolve) => signal.addEventListener("abort", resolve, { once: true }));
    }
    const app = createApp(createMemoryStore(), verify, { searchStream: slow });
    const response = await app.request("/v1/search/stream", post({ query: "ביצים" }));
    const reader = response.body!.getReader();
    await reader.read();
    await reader.cancel();
    expect(seen?.aborted).toBe(true);
  });

  it("keeps the JSON /v1/search route", async () => {
    const search = vi.fn().mockResolvedValue({ answer: "", savedRecipes: [], webRecipes: [] });
    const app = createApp(createMemoryStore(), verify, { search });
    const response = await app.request("/v1/search", post({ query: "ביצים" }));
    expect(response.status).toBe(200);
  });
});

describe("the Vercel entry's Node wrapper does not buffer the stream", () => {
  // api/index.ts wraps the app with getRequestListener; .vc-config.json sets
  // supportsResponseStreaming. Here the same wrapper serves a real socket:
  // the first frame must arrive while the run is still waiting.
  it("delivers the first event before the run finishes", async () => {
    let release!: () => void;
    const gate = new Promise<void>((resolve) => (release = resolve));
    async function* gated(): AsyncGenerator<SearchEvent> {
      yield { type: "text", delta: "נסו" };
      await gate;
      yield result;
    }
    const app = createApp(createMemoryStore(), verify, { searchStream: gated });
    const server = createServer(getRequestListener(app.fetch));
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    try {
      const { port } = server.address() as AddressInfo;
      const response = await fetch(`http://127.0.0.1:${port}/v1/search/stream`, post({ query: "ביצים" }));
      const reader = response.body!.getReader();
      const first = await reader.read();
      expect(new TextDecoder().decode(first.value)).toContain('"type":"text"');
      release();
      let rest = "";
      for (let chunk = await reader.read(); !chunk.done; chunk = await reader.read()) {
        rest += new TextDecoder().decode(chunk.value);
      }
      expect(rest).toContain('"type":"result"');
    } finally {
      release();
      server.close();
    }
  });
});
