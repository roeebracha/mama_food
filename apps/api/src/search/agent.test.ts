import { recipeSchema, type Recipe } from "@mama/shared";
import { tool } from "ai";
import { MockLanguageModelV4 } from "ai/test";
import { describe, expect, it, vi } from "vitest";
import { z } from "zod";

import { createMemoryStore } from "../memory-store";
import type { Caller } from "../store";
import {
  collectCards,
  completeSentences,
  MAX_SNIPPET_CHARS,
  runSearchAgent,
  SEARCH_AGENT_MAX_OUTPUT_TOKENS,
  shortSnippet,
  type SearchRunRecord,
} from "./agent";

const cookA: Caller = { userId: "user-a", jwt: "token-a" };
const cookB: Caller = { userId: "user-b", jwt: "token-b" };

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
    ingredients: names.map((name, index) => ({ id: `${id}-${index}`, quantity: null, unit: null, name, note: null })),
    steps: [{ id: `${id}-s`, order: 1, text: "לבשל." }],
  });
}

const usage = {
  inputTokens: { total: 100, noCache: 100, cacheRead: undefined, cacheWrite: undefined },
  outputTokens: { total: 20, text: 20, reasoning: undefined },
};

function toolCall(toolCallId: string, toolName: string, input: unknown) {
  return { type: "tool-call" as const, toolCallId, toolName, input: JSON.stringify(input) };
}

/** Step one calls both tools. Step two answers in Hebrew. */
function scriptedModel() {
  return new MockLanguageModelV4({
    doGenerate: [
      {
        content: [
          toolCall("c1", "findSavedRecipes", { ingredients: ["ביצים", "עגבניות"] }),
          toolCall("c2", "searchWebRecipes", { query: "מתכון עם ביצים ועגבניות" }),
        ],
        finishReason: { unified: "tool-calls", raw: undefined },
        usage,
        warnings: [],
      },
      {
        content: [{ type: "text", text: " יש לך שקשוקה שמורה, וגם מצאתי רעיון חדש. " }],
        finishReason: { unified: "stop", raw: undefined },
        usage,
        warnings: [],
      },
    ],
  });
}

function fakeWebSearch() {
  return tool({
    description: "test web search",
    inputSchema: z.object({ query: z.string() }),
    execute: async () => ({
      id: "search-1",
      results: [
        { title: "פריטטה עגבניות", url: "https://example.co.il/frittata", snippet: "ביצים ועגבניות" },
        { title: "קישור שבור", url: "javascript:alert(1)", snippet: "" },
      ],
    }),
  });
}

describe("search agent", () => {
  it("returns a Hebrew answer, the cook's own saved matches, and web cards", async () => {
    const store = createMemoryStore();
    await store.saveRecipe(cookA, recipe("a1", "שקשוקה", ["ביצים", "עגבניות", "בצל"]));
    await store.saveRecipe(cookB, recipe("b1", "חביתה של שכן", ["ביצים"]));
    const records: SearchRunRecord[] = [];

    const result = await runSearchAgent(store, cookA, "יש לי ביצים ועגבניות", {
      modelId: "openai/gpt-5-mini",
      model: scriptedModel(),
      webSearch: fakeWebSearch(),
      log: (_message, record) => records.push(record),
      now: (() => {
        const times = [1000, 4000];
        return () => times.shift() ?? 0;
      })(),
    });

    expect(result).toEqual({
      answer: "יש לך שקשוקה שמורה, וגם מצאתי רעיון חדש.",
      savedRecipes: [
        {
          recipeId: "a1",
          title: "שקשוקה",
          matchedIngredients: ["ביצים", "עגבניות"],
          missingIngredients: ["בצל"],
        },
      ],
      webRecipes: [{ title: "פריטטה עגבניות", url: "https://example.co.il/frittata", snippet: "ביצים ועגבניות" }],
    });
    expect(records).toEqual([
      {
        modelId: "openai/gpt-5-mini",
        ok: true,
        ms: 3000,
        steps: 2,
        tools: ["findSavedRecipes", "searchWebRecipes"],
        inputTokens: 200,
        outputTokens: 40,
      },
    ]);
  });

  it("logs a failed run and rethrows it for the route", async () => {
    const log = vi.fn();
    const model = new MockLanguageModelV4({
      doGenerate: async () => {
        throw new Error("gateway down");
      },
    });
    await expect(
      runSearchAgent(createMemoryStore(), cookA, "מה לבשל?", {
        modelId: "google/gemini-3.5-flash",
        model,
        webSearch: fakeWebSearch(),
        log,
      }),
    ).rejects.toThrow();
    expect(log).toHaveBeenCalledWith("search agent run", expect.objectContaining({ ok: false }));
  });
});

describe("collectCards", () => {
  it("ignores a web search error and keeps the first copy of a recipe", () => {
    const match = { recipeId: "a1", title: "שקשוקה", matchedIngredients: ["ביצים"], missingIngredients: [] };
    const cards = collectCards([
      { toolName: "findSavedRecipes", output: { recipes: [match] } },
      { toolName: "findSavedRecipes", output: { recipes: [{ ...match, title: "אחר" }] } },
      { toolName: "searchWebRecipes", output: { error: "rate_limit", message: "slow down" } },
    ]);
    expect(cards).toEqual({ savedRecipes: [match], webRecipes: [] });
  });
});

describe("answers the cook can read", () => {
  it("gives each model call room to think before it answers, and asks for the plural", async () => {
    const model = scriptedModel();
    await runSearchAgent(createMemoryStore(), cookA, "יש לי ביצים", {
      modelId: "google/gemini-3.5-flash",
      model,
      webSearch: fakeWebSearch(),
      log: () => {},
    });
    const call = model.doGenerateCalls[0];
    expect(call?.maxOutputTokens).toBe(SEARCH_AGENT_MAX_OUTPUT_TOKENS);
    expect(JSON.stringify(call?.prompt)).toContain("תוכלו");
  });

  it("drops a sentence the token cap cut off", async () => {
    const model = new MockLanguageModelV4({
      doGenerate: {
        content: [{ type: "text", text: "מה דעתכם על עוגת תותים? אפשר גם עוגת תפוחים וקינמ" }],
        finishReason: { unified: "length", raw: undefined },
        usage,
        warnings: [],
      },
    });
    const result = await runSearchAgent(createMemoryStore(), cookA, "עוגה לשבת", {
      modelId: "google/gemini-3.5-flash",
      model,
      webSearch: fakeWebSearch(),
      log: () => {},
    });
    expect(result.answer).toBe("מה דעתכם על עוגת תותים?");
  });

  it("keeps a finished answer whole, and returns nothing when no sentence finished", () => {
    expect(completeSentences(" נסו שקשוקה. בתיאבון ", false)).toBe("נסו שקשוקה. בתיאבון");
    expect(completeSentences("עוגת תפוחים וקינמ", true)).toBe("");
  });

  it("cuts a web snippet to one short line at a word", () => {
    const page = `מתכון\nלעוגה ${"חמאתית ורכה עם תותים ".repeat(30)}`;
    const snippet = shortSnippet(page);
    expect(snippet.length).toBeLessThanOrEqual(MAX_SNIPPET_CHARS);
    expect(snippet).not.toContain("\n");
    expect(snippet.endsWith("…")).toBe(true);
    expect(snippet.slice(0, -1).endsWith(" ")).toBe(false);
    expect(shortSnippet("  קצר  ")).toBe("קצר");
  });
});
