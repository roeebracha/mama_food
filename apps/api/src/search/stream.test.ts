import { createSearchEventParser, recipeSchema, type SearchEvent } from "@mama/shared";
import { tool } from "ai";
import { convertArrayToReadableStream, MockLanguageModelV4 } from "ai/test";
import { describe, expect, it, vi } from "vitest";
import { z } from "zod";

import { createMemoryStore } from "../memory-store";
import type { Caller } from "../store";
import { runSearchAgent, searchOutcome, streamSearchAgent, type SearchRunRecord } from "./agent";
import { SEARCH_FAILED_MESSAGE } from "./messages";

const cookA: Caller = { userId: "user-a", jwt: "token-a" };
const usage = {
  inputTokens: { total: 100, noCache: 100, cacheRead: undefined, cacheWrite: undefined },
  outputTokens: { total: 20, text: 20, reasoning: undefined },
};

type StreamResult = Awaited<ReturnType<MockLanguageModelV4["doStream"]>>;
type Part = StreamResult["stream"] extends ReadableStream<infer P> ? P : never;

function textParts(...deltas: string[]): Part[] {
  return [
    { type: "text-start", id: "t" },
    ...deltas.map((delta) => ({ type: "text-delta", id: "t", delta })),
    { type: "text-end", id: "t" },
  ] as Part[];
}

function step(parts: Part[], finish: "stop" | "tool-calls" | "length") {
  return {
    stream: convertArrayToReadableStream<Part>([
      { type: "stream-start", warnings: [] },
      ...parts,
      { type: "finish", finishReason: { unified: finish, raw: undefined }, usage },
    ] as Part[]),
  };
}

function call(toolCallId: string, toolName: string, input: unknown): Part {
  return { type: "tool-call", toolCallId, toolName, input: JSON.stringify(input) } as Part;
}

function webSearch() {
  return tool({
    description: "test web search",
    inputSchema: z.object({ query: z.string() }),
    execute: async () => ({ results: [] }),
  });
}

function shakshuka() {
  const now = "2026-12-08T08:00:00.000Z";
  return recipeSchema.parse({
    id: "a1",
    title: "שקשוקה",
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
    ingredients: [{ id: "i1", quantity: null, unit: null, name: "ביצים", note: null }],
    steps: [{ id: "s1", order: 1, text: "לבשל." }],
  });
}

async function collect(events: AsyncIterable<SearchEvent>): Promise<SearchEvent[]> {
  const all: SearchEvent[] = [];
  for await (const event of events) {
    all.push(event);
  }
  return all;
}

const terminal = (events: SearchEvent[]) => events.filter((event) => event.type === "result" || event.type === "error");

describe("streamSearchAgent", () => {
  it("streams status around each tool, text as written, then one authoritative result", async () => {
    const store = createMemoryStore();
    await store.saveRecipe(cookA, shakshuka());
    const model = new MockLanguageModelV4({
      doStream: [
        step([...textParts("רגע, אני בודקת…"), call("c1", "findSavedRecipes", { ingredients: ["ביצים"] })], "tool-calls"),
        step(textParts("נסו שקשוקה. ", "המתכון ב-https://x.co/a."), "stop"),
      ],
    });
    const records: SearchRunRecord[] = [];
    const events = await collect(
      streamSearchAgent(store, cookA, { query: "יש לי ביצים" }, {
        modelId: "m",
        model,
        webSearch: webSearch(),
        log: (_m, record) => records.push(record),
      }),
    );
    expect(events.filter((event) => event.type === "status")).toEqual([
      { type: "status", tool: "findSavedRecipes", phase: "start" },
      { type: "status", tool: "findSavedRecipes", phase: "end" },
    ]);
    expect(events.filter((event) => event.type === "text").map((event) => event.delta).join("")).toContain("נסו שקשוקה.");
    expect(terminal(events)).toHaveLength(1);
    // The result is scrubbed and holds the cards; the streamed URL sentence is gone from it.
    expect(events.at(-1)).toEqual({
      type: "result",
      result: {
        answer: "נסו שקשוקה.",
        savedRecipes: [{ recipeId: "a1", title: "שקשוקה", matchedIngredients: ["ביצים"], missingIngredients: [] }],
        webRecipes: [],
        outcome: "found",
      },
    });
    expect(records).toEqual([expect.objectContaining({ ok: true, groundingViolations: 1, historyTurns: 0 })]);
  });

  it("never streams a sentence with a URL or a uuid, even when it is split across deltas", async () => {
    const model = new MockLanguageModelV4({
      doStream: [
        step(
          textParts("נסו שקשוקה. ", "המתכון ב-htt", "ps://evil.exa", "mple/x שווה. ", "מספר 11111111-1111-", "4111-8111-111111111111 הוא העוגה! ", "בתיאבון.", " ועוד חצי משפט"),
          "stop",
        ),
      ],
    });
    const events = await collect(
      streamSearchAgent(createMemoryStore(), cookA, { query: "מה לבשל?" }, { modelId: "m", model, webSearch: webSearch(), log: () => {} }),
    );
    const streamed = events.filter((event) => event.type === "text").map((event) => event.delta);
    const all = streamed.join("");
    expect(all).not.toMatch(/https?:|evil|11111111/);
    expect(all).toContain("נסו שקשוקה.");
    expect(all).toContain("בתיאבון.");
    expect(all).toContain("ועוד חצי משפט");
    // Each text event is whole, already scrubbed sentences.
    for (const delta of streamed) {
      expect(delta).toMatch(/[.!?…]\s*$|חצי משפט$/);
    }
    expect(events.at(-1)).toMatchObject({ type: "result", result: { answer: "נסו שקשוקה. בתיאבון. ועוד חצי משפט" } });
  });

  it("drops the unfinished last sentence from the stream when the token cap cut it off", async () => {
    const model = new MockLanguageModelV4({ doStream: [step(textParts("נסו שקשוקה. ואז להוסיף עוד קצת"), "length")] });
    const events = await collect(
      streamSearchAgent(createMemoryStore(), cookA, { query: "מה לבשל?" }, { modelId: "m", model, webSearch: webSearch(), log: () => {} }),
    );
    expect(events.filter((event) => event.type === "text").map((event) => event.delta).join("")).toBe("נסו שקשוקה. ");
  });

  it("never streams a bare domain or a link split by a line break", async () => {
    const model = new MockLanguageModelV4({
      doStream: [step(textParts("נסו שקשוקה.\n", "ראו evil.\n", "example/x עכשיו.\n", "וגם evil.example/y.\n", "בתיאבון."), "stop")],
    });
    const events = await collect(
      streamSearchAgent(createMemoryStore(), cookA, { query: "מה לבשל?" }, { modelId: "m", model, webSearch: webSearch(), log: () => {} }),
    );
    const all = events.filter((event) => event.type === "text").map((event) => event.delta).join("");
    expect(all).not.toContain("evil");
    expect(all).not.toContain("example");
    expect(all).toContain("נסו שקשוקה.");
    expect(all).toContain("בתיאבון.");
  });

  it("ends with an error event, never a no-match result, when a tool throws", async () => {
    const store = createMemoryStore();
    vi.spyOn(store, "listRecipes").mockRejectedValue(new Error("postgres down"));
    const model = new MockLanguageModelV4({
      doStream: [
        step([call("c1", "findSavedRecipes", { ingredients: ["ביצים"] })], "tool-calls"),
        step(textParts("לא מצאתי מתכון."), "stop"),
      ],
    });
    const events = await collect(
      streamSearchAgent(store, cookA, { query: "ביצים" }, { modelId: "m", model, webSearch: webSearch(), log: () => {} }),
    );
    expect(terminal(events)).toEqual([{ type: "error", message: SEARCH_FAILED_MESSAGE, retryable: true }]);
    expect(events.at(-1)?.type).toBe("error");
  });

  it("ends with an error event when the model fails mid-stream", async () => {
    const model = new MockLanguageModelV4({
      doStream: async () => {
        throw new Error("gateway down");
      },
    });
    const events = await collect(
      streamSearchAgent(createMemoryStore(), cookA, { query: "מה לבשל?" }, { modelId: "m", model, webSearch: webSearch(), log: () => {} }),
    );
    expect(terminal(events)).toEqual([{ type: "error", message: SEARCH_FAILED_MESSAGE, retryable: true }]);
  });

  it("marks an answer with no tool as no-tool, and a tool with no cards as no-match", async () => {
    const offTopic = new MockLanguageModelV4({ doStream: [step(textParts("אני עוזרת במתכונים. שאלו אותי מה לבשל."), "stop")] });
    const events = await collect(
      streamSearchAgent(createMemoryStore(), cookA, { query: "מה מזג האוויר?" }, { modelId: "m", model: offTopic, webSearch: webSearch(), log: () => {} }),
    );
    expect(events.at(-1)).toMatchObject({ type: "result", result: { outcome: "no-tool" } });

    const empty = new MockLanguageModelV4({
      doStream: [step([call("c1", "findSavedRecipes", { ingredients: ["חציל"] })], "tool-calls"), step(textParts("אין מתכון שמור עם חציל."), "stop")],
    });
    const none = await collect(
      streamSearchAgent(createMemoryStore(), cookA, { query: "חציל" }, { modelId: "m", model: empty, webSearch: webSearch(), log: () => {} }),
    );
    expect(none.at(-1)).toMatchObject({ type: "result", result: { outcome: "no-match", savedRecipes: [] } });
  });

  it("passes the client's abort to the model and sends no terminal event to nobody", async () => {
    const client = new AbortController();
    let seen: AbortSignal | undefined;
    const model = new MockLanguageModelV4({
      doStream: async (options) => {
        seen = options.abortSignal;
        return {
          stream: new ReadableStream<Part>({
            start(controller) {
              controller.enqueue({ type: "stream-start", warnings: [] });
              controller.enqueue({ type: "text-start", id: "t" });
              controller.enqueue({ type: "text-delta", id: "t", delta: "נסו " });
              options.abortSignal?.addEventListener("abort", () => controller.error(new DOMException("aborted", "AbortError")));
            },
          }),
        };
      },
    });
    const events: SearchEvent[] = [];
    // Text is only sent once its sentence ends, so abort on a timer instead.
    setTimeout(() => client.abort(), 10);
    for await (const event of streamSearchAgent(createMemoryStore(), cookA, { query: "מה לבשל?" }, {
      modelId: "m",
      model,
      webSearch: webSearch(),
      log: () => {},
      signal: client.signal,
    })) {
      events.push(event);
    }
    expect(seen?.aborted).toBe(true);
    expect(terminal(events)).toEqual([]);
  });

  it("times out into an error event", async () => {
    const model = new MockLanguageModelV4({
      doStream: async (options) => ({
        stream: new ReadableStream<Part>({
          start(controller) {
            controller.enqueue({ type: "stream-start", warnings: [] });
            options.abortSignal?.addEventListener("abort", () => controller.error(new DOMException("timeout", "TimeoutError")));
          },
        }),
      }),
    });
    const events = await collect(
      streamSearchAgent(createMemoryStore(), cookA, { query: "מה לבשל?" }, { modelId: "m", model, webSearch: webSearch(), log: () => {}, timeoutMs: 20 }),
    );
    expect(terminal(events)).toEqual([{ type: "error", message: SEARCH_FAILED_MESSAGE, retryable: true }]);
  });
});

describe("outcome", () => {
  const card = { recipeId: "a", title: "א", matchedIngredients: [], missingIngredients: [] };
  it("is computed in code from cards and tools", () => {
    expect(searchOutcome({ savedRecipes: [card], webRecipes: [] }, ["findSavedRecipes"], false)).toBe("found");
    expect(searchOutcome({ savedRecipes: [], webRecipes: [] }, ["findSavedRecipes"], false)).toBe("no-match");
    expect(searchOutcome({ savedRecipes: [], webRecipes: [] }, [], false)).toBe("no-tool");
    expect(searchOutcome({ savedRecipes: [], webRecipes: [] }, [], true)).toBe("no-match");
  });

  it("comes back on the JSON route too", async () => {
    const model = new MockLanguageModelV4({
      doGenerate: {
        content: [{ type: "text", text: "אני עוזרת במתכונים." }],
        finishReason: { unified: "stop", raw: undefined },
        usage,
        warnings: [],
      },
    });
    const result = await runSearchAgent(createMemoryStore(), cookA, { query: "מה השעה?" }, { modelId: "m", model, webSearch: webSearch(), log: () => {} });
    expect(result.outcome).toBe("no-tool");
  });
});

describe("SSE parse of a whole stream", () => {
  it("round-trips through the shared parser in order", async () => {
    const model = new MockLanguageModelV4({ doStream: [step(textParts("נסו ", "שקשוקה."), "stop")] });
    const events = await collect(
      streamSearchAgent(createMemoryStore(), cookA, { query: "מה לבשל?" }, { modelId: "m", model, webSearch: webSearch(), log: () => {} }),
    );
    const { encodeSearchEvent } = await import("@mama/shared");
    expect(createSearchEventParser()(events.map(encodeSearchEvent).join(""))).toEqual(events);
  });
});
