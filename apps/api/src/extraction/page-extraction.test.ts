import { describe, expect, it } from "vitest";

import { createMemoryStore } from "../memory-store";
import type { Caller } from "../store";
import { PAGE_MAX_HOPS, type PageFetchLimits } from "./limits";
import {
  PAGE_BLOCKED_MESSAGE,
  PAGE_EXTRACTION_FAILED_MESSAGE,
  PAGE_NOT_FOUND_MESSAGE,
  PAGE_NO_RECIPE_MESSAGE,
  PAGE_REFUSED_MESSAGE,
} from "./messages";
import { PageFetchError } from "./page-fetch";
import { runScheduledExtraction, siteForLog } from "./worker";

const caller: Caller = { userId: "user-a", jwt: "token-a" };

const limits: PageFetchLimits = {
  timeoutMs: 1_000,
  maxBytes: 100_000,
  maxChars: 20_000,
  maxHops: PAGE_MAX_HOPS,
};

const jsonLd = {
  "@context": "https://schema.org",
  "@type": "Recipe",
  name: "עוגת שוקולד",
  recipeYield: "8",
  prepTime: "PT15M",
  recipeIngredient: ["200 גרם שוקולד", "3 ביצים"],
  recipeInstructions: ["להמיס את השוקולד.", "לקפל את הביצים."],
};

function htmlWithRecipe(): string {
  return `<html lang="he"><head><script type="application/ld+json">${JSON.stringify(jsonLd)}</script></head><body><h1>עוגת שוקולד</h1></body></html>`;
}

function htmlWithoutRecipe(): string {
  return `<html lang="he"><body><p>${"מתכון כלשהו בלי נתונים מסודרים. ".repeat(20)}</p></body></html>`;
}

async function linkJob(store: ReturnType<typeof createMemoryStore>, url: string) {
  return store.startJob(caller, { sourceType: "link", sourceUrl: url });
}

function neverCalled() {
  return async () => {
    throw new Error("the model must not be called");
  };
}

describe("a link extraction job", () => {
  it("finishes from the page's own recipe without calling the model", async () => {
    const store = createMemoryStore();
    const job = await linkJob(store, "https://example.com/cake");
    const done = await runScheduledExtraction({
      store,
      caller,
      job,
      readImage: async () => null,
      fetchPage: async () => ({ url: "https://example.com/cake", html: htmlWithRecipe() }),
      pageLimits: limits,
      modelId: "test-model",
      callModel: neverCalled(),
      log: () => {},
    });
    expect(done.status).toBe("done");
    expect(done.result?.title).toBe("עוגת שוקולד");
    expect(done.result?.sourceType).toBe("link");
    expect(done.result?.sourceUrl).toBe("https://example.com/cake");
    expect(done.result?.originalImages).toEqual([]);
    expect(done.result?.servings).toBe(8);
  });

  it("falls back to the model with the page as text, and keeps the page on the draft", async () => {
    const store = createMemoryStore();
    const job = await linkJob(store, "https://example.com/post");
    const seen: { kind: string; text?: string; url?: string }[] = [];
    const done = await runScheduledExtraction({
      store,
      caller,
      job,
      readImage: async () => null,
      fetchPage: async () => ({ url: "https://example.com/post", html: htmlWithoutRecipe() }),
      pageLimits: limits,
      modelId: "test-model",
      callModel: async (call) => {
        seen.push(call.source);
        return {
          title: "עוגה מהבלוג",
          servings: null,
          prepTimeMinutes: null,
          cookTimeMinutes: null,
          notes: null,
          tags: [],
          ingredients: [{ quantity: 2, unit: "כוסות", name: "קמח", note: null }],
          steps: ["לערבב."],
        };
      },
      log: () => {},
    });
    expect(seen).toHaveLength(1);
    expect(seen[0]?.kind).toBe("page");
    expect(seen[0]?.url).toBe("https://example.com/post");
    expect(seen[0]?.text).toContain("מתכון כלשהו");
    expect(seen[0]?.text).not.toContain("<p>");
    expect(done.status).toBe("done");
    expect(done.result?.sourceUrl).toBe("https://example.com/post");
  });

  it("never reads an image for a link job", async () => {
    const store = createMemoryStore();
    const job = await linkJob(store, "https://example.com/cake");
    let readImages = 0;
    await runScheduledExtraction({
      store,
      caller,
      job,
      readImage: async () => {
        readImages += 1;
        return null;
      },
      fetchPage: async () => ({ url: "https://example.com/cake", html: htmlWithRecipe() }),
      pageLimits: limits,
      modelId: "test-model",
      callModel: neverCalled(),
      log: () => {},
    });
    expect(readImages).toBe(0);
  });

  it("stores one Hebrew sentence per reason the page could not be read", async () => {
    const cases: [string, string][] = [
      ["host-not-public", PAGE_BLOCKED_MESSAGE],
      ["not-found", PAGE_NOT_FOUND_MESSAGE],
      ["refused-by-site", PAGE_REFUSED_MESSAGE],
      ["not-a-page", PAGE_NO_RECIPE_MESSAGE],
    ];
    for (const [reason, message] of cases) {
      const store = createMemoryStore();
      const job = await linkJob(store, "https://example.com/recipe");
      const failed = await runScheduledExtraction({
        store,
        caller,
        job,
        readImage: async () => null,
        fetchPage: async () => {
          throw new PageFetchError(reason as "not-found");
        },
        pageLimits: limits,
        modelId: "test-model",
        callModel: neverCalled(),
        log: () => {},
      });
      expect(failed.status, reason).toBe("failed");
      expect(failed.error, reason).toBe(message);
      expect(failed.result).toBeNull();
      // The reason never leaks the address or an internal word to the cook.
      expect(failed.error).not.toMatch(/http|dns|host|fetch|SSRF/i);
    }
  });

  it("says so when the page opened but holds no recipe at all", async () => {
    const store = createMemoryStore();
    const job = await linkJob(store, "https://example.com/empty");
    const failed = await runScheduledExtraction({
      store,
      caller,
      job,
      readImage: async () => null,
      fetchPage: async () => ({ url: "https://example.com/empty", html: "<html><body>.</body></html>" }),
      pageLimits: limits,
      modelId: "test-model",
      callModel: neverCalled(),
      log: () => {},
    });
    expect(failed.status).toBe("failed");
    expect(failed.error).toBe(PAGE_NO_RECIPE_MESSAGE);
  });

  it("fails a link job about the page, not about a photo, when the model fails", async () => {
    const store = createMemoryStore();
    const job = await linkJob(store, "https://example.com/post");
    const failed = await runScheduledExtraction({
      store,
      caller,
      job,
      readImage: async () => null,
      fetchPage: async () => ({ url: "https://example.com/post", html: htmlWithoutRecipe() }),
      pageLimits: limits,
      modelId: "test-model",
      callModel: async () => ({ title: "" }),
      log: () => {},
    });
    expect(failed.status).toBe("failed");
    expect(failed.error).toBe(PAGE_EXTRACTION_FAILED_MESSAGE);
  });

  it("logs the refusal with the site only, and keeps the address out of what it stores", async () => {
    const store = createMemoryStore();
    const link = "https://example.com/share/abc123?token=SECRET&session=s-1#frag";
    const job = await linkJob(store, link);
    const logged: { message: string; detail: unknown }[] = [];
    const failed = await runScheduledExtraction({
      store,
      caller,
      job,
      readImage: async () => null,
      fetchPage: async () => {
        throw new PageFetchError("host-not-public");
      },
      pageLimits: limits,
      modelId: "test-model",
      callModel: neverCalled(),
      log: (message, detail) => logged.push({ message, detail }),
    });
    expect(logged[0]?.message).toContain("page fetch failed");
    expect(logged[0]?.detail).toEqual({
      jobId: job.id,
      site: "https://example.com",
      reason: "host-not-public",
    });
    expect(JSON.stringify(logged)).not.toContain("SECRET");
    expect(JSON.stringify(logged)).not.toContain("abc123");
    expect(failed.error).not.toContain("example.com");
  });

  it("never logs the path or query of a page it did read, whether or not it found a recipe", async () => {
    const link = "https://example.com/p/xyz789?token=SECRET";
    for (const html of [htmlWithRecipe(), "<p>קצר</p>"]) {
      const store = createMemoryStore();
      const job = await linkJob(store, link);
      const logged: { message: string; detail: unknown }[] = [];
      await runScheduledExtraction({
        store,
        caller,
        job,
        readImage: async () => null,
        fetchPage: async () => ({ url: link, html }),
        pageLimits: limits,
        modelId: "test-model",
        callModel: neverCalled(),
        log: (message, detail) => logged.push({ message, detail }),
      });
      expect(logged.length).toBeGreaterThan(0);
      expect(JSON.stringify(logged)).toContain("https://example.com");
      expect(JSON.stringify(logged)).not.toContain("SECRET");
      expect(JSON.stringify(logged)).not.toContain("xyz789");
    }
  });
});

describe("siteForLog", () => {
  it("keeps the origin and drops the path, query, fragment and credentials", () => {
    expect(siteForLog("https://user:pw@example.com:443/a/b?q=1#f")).toBe("https://example.com");
    expect(siteForLog("http://example.com:8080/x?token=1")).toBe("http://example.com:8080");
  });

  it("does not echo something that is not an address", () => {
    expect(siteForLog("not a url ?token=SECRET")).toBe("(not a web address)");
  });
});
