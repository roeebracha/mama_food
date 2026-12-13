import { recipeSchema, type Recipe } from "@mama/shared";
import { describe, expect, it, vi } from "vitest";

import { createApp, errorSummary } from "./app";
import { RATE_LIMIT_MESSAGE } from "./extraction/messages";
import { SEARCH_FAILED_MESSAGE } from "./search/messages";
import { createMemoryStore } from "./memory-store";
import type { Caller } from "./store";

const tokens: Record<string, string> = {
  "token-a": "user-a",
  "token-b": "user-b",
};

function verify(header: string | undefined): Promise<Caller | null> {
  const token = header?.startsWith("Bearer ") ? header.slice("Bearer ".length) : "";
  const userId = tokens[token];
  if (!userId) {
    return Promise.resolve(null);
  }
  return Promise.resolve({ userId, jwt: token });
}

function recipe(categoryId: string, title = "שקשוקה"): Recipe {
  const now = "2026-12-06T08:00:00.000Z";
  return recipeSchema.parse({
    id: "client-id",
    title,
    servings: 2,
    prepTimeMinutes: 10,
    cookTimeMinutes: null,
    categoryIds: [categoryId],
    tags: ["בוקר"],
    sourceType: "manual",
    originalImages: [{ id: "img", path: "users/user-a/note.jpg" }],
    notes: null,
    createdAt: now,
    updatedAt: now,
    ingredients: [{ id: "ing", quantity: 2, unit: null, name: "ביצים", note: null }],
    steps: [{ id: "step", order: 1, text: "לטגן." }],
  });
}

describe("api handlers", () => {
  it("rejects a missing token", async () => {
    const app = createApp(createMemoryStore(), verify);
    const response = await app.request("/v1/recipes");
    expect(response.status).toBe(401);
  });

  it("seeds starter categories once and keeps each account separate", async () => {
    const app = createApp(createMemoryStore(), verify);
    const first = await app.request("/v1/bootstrap", {
      method: "POST",
      headers: { authorization: "Bearer token-a" },
    });
    const seeded = (await first.json()) as { categories: { id: string; name: string }[] };
    expect(seeded.categories.map((category) => category.name)).toEqual([
      "של סבתא",
      "שבת וחג",
      "מהיר ליום חול",
      "אפייה",
      "סלטים",
      "מרקים",
    ]);
    const second = await app.request("/v1/bootstrap", {
      method: "POST",
      headers: { authorization: "Bearer token-a" },
    });
    const again = (await second.json()) as { categories: { id: string }[] };
    expect(again.categories.map((category) => category.id)).toEqual(
      seeded.categories.map((category) => category.id),
    );

    const other = await app.request("/v1/categories", {
      headers: { authorization: "Bearer token-b" },
    });
    expect(await other.json()).toEqual({ categories: [] });
  });

  it("saves a recipe for its owner and hides it from everyone else", async () => {
    const app = createApp(createMemoryStore(), verify);
    const boot = await app.request("/v1/bootstrap", {
      method: "POST",
      headers: { authorization: "Bearer token-a" },
    });
    const categories = ((await boot.json()) as { categories: { id: string }[] }).categories;
    const categoryId = categories[0]?.id;
    expect(categoryId).toBeTruthy();

    const created = await app.request("/v1/recipes", {
      method: "POST",
      headers: { authorization: "Bearer token-a", "content-type": "application/json" },
      body: JSON.stringify(recipe(categoryId!)),
    });
    expect(created.status).toBe(201);
    const saved = ((await created.json()) as { recipe: Recipe }).recipe;
    expect(saved.id).not.toBe("client-id");
    expect(saved.title).toBe("שקשוקה");

    const hidden = await app.request(`/v1/recipes/${saved.id}`, {
      headers: { authorization: "Bearer token-b" },
    });
    expect(hidden.status).toBe(404);

    const listed = await app.request("/v1/recipes", {
      headers: { authorization: "Bearer token-b" },
    });
    expect(await listed.json()).toEqual({ recipes: [] });
  });

  it("refuses to delete a category that still has a recipe", async () => {
    const app = createApp(createMemoryStore(), verify);
    const boot = await app.request("/v1/bootstrap", {
      method: "POST",
      headers: { authorization: "Bearer token-a" },
    });
    const categoryId = ((await boot.json()) as { categories: { id: string }[] }).categories[0]!.id;
    await app.request("/v1/recipes", {
      method: "POST",
      headers: { authorization: "Bearer token-a", "content-type": "application/json" },
      body: JSON.stringify(recipe(categoryId)),
    });
    const blocked = await app.request(`/v1/categories/${categoryId}`, {
      method: "DELETE",
      headers: { authorization: "Bearer token-a" },
    });
    expect(blocked.status).toBe(409);
  });

  it("rejects a recipe that fails the shared schema", async () => {
    const app = createApp(createMemoryStore(), verify);
    const response = await app.request("/v1/recipes", {
      method: "POST",
      headers: { authorization: "Bearer token-a", "content-type": "application/json" },
      body: JSON.stringify({ title: "" }),
    });
    expect(response.status).toBe(400);
  });

  it("starts an extraction job and returns it only to its owner", async () => {
    const app = createApp(createMemoryStore(), verify);
    const started = await app.request("/v1/extraction-jobs", {
      method: "POST",
      headers: { authorization: "Bearer token-a", "content-type": "application/json" },
      body: JSON.stringify({
        sourceType: "handwritten",
        imageRefs: [{ id: "img-1", path: "users/user-a/note.jpg" }],
      }),
    });
    expect(started.status).toBe(202);
    const job = ((await started.json()) as { job: { id: string; status: string; result: null } }).job;
    expect(job.status).toBe("queued");
    expect(job.result).toBeNull();

    const fetched = await app.request(`/v1/extraction-jobs/${job.id}`, {
      headers: { authorization: "Bearer token-a" },
    });
    expect(fetched.status).toBe(200);

    const hidden = await app.request(`/v1/extraction-jobs/${job.id}`, {
      headers: { authorization: "Bearer token-b" },
    });
    expect(hidden.status).toBe(404);
  });

  it("starts a link job from a URL alone, with no image", async () => {
    const app = createApp(createMemoryStore(), verify);
    const started = await app.request("/v1/extraction-jobs", {
      method: "POST",
      headers: { authorization: "Bearer token-a", "content-type": "application/json" },
      body: JSON.stringify({ sourceType: "link", sourceUrl: "https://example.com/recipe" }),
    });
    expect(started.status).toBe(202);
    const job = (
      (await started.json()) as {
        job: { status: string; sourceUrl: string; imageRefs: unknown[] };
      }
    ).job;
    expect(job.status).toBe("queued");
    expect(job.sourceUrl).toBe("https://example.com/recipe");
    expect(job.imageRefs).toEqual([]);
  });

  it("refuses a link the server would never fetch, before a job exists", async () => {
    const store = createMemoryStore();
    const app = createApp(store, verify);
    for (const sourceUrl of [
      "http://localhost/admin",
      "http://169.254.169.254/latest/meta-data/",
      "http://[::1]/",
      "http://example.com:8080/",
      "file:///etc/passwd",
      "not a url",
    ]) {
      const response = await app.request("/v1/extraction-jobs", {
        method: "POST",
        headers: { authorization: "Bearer token-a", "content-type": "application/json" },
        body: JSON.stringify({ sourceType: "link", sourceUrl }),
      });
      expect(response.status, sourceUrl).toBe(400);
    }
    expect(
      await store.countRecentJobs({ userId: "user-a", jwt: "token-a" }, "2000-01-01T00:00:00.000Z"),
    ).toBe(0);
  });

  it("refuses a body that mixes the two kinds of source", async () => {
    const app = createApp(createMemoryStore(), verify);
    const bodies = [
      { sourceType: "link", imageRefs: [{ id: "img", path: "users/user-a/note.jpg" }] },
      { sourceType: "photo", sourceUrl: "https://example.com/recipe" },
      { sourceType: "link" },
    ];
    for (const body of bodies) {
      const response = await app.request("/v1/extraction-jobs", {
        method: "POST",
        headers: { authorization: "Bearer token-a", "content-type": "application/json" },
        body: JSON.stringify(body),
      });
      expect(response.status, JSON.stringify(body)).toBe(400);
    }
  });

  it("issues an upload under the caller and refuses another user's path", async () => {
    const app = createApp(createMemoryStore(), verify);
    const created = await app.request("/v1/uploads", {
      method: "POST",
      headers: { authorization: "Bearer token-a" },
    });
    expect(created.status).toBe(201);
    const upload = (await created.json()) as { path: string; signedUrl: string };
    expect(upload.path.startsWith("users/user-a/")).toBe(true);

    const allowed = await app.request(`/v1/images?path=${encodeURIComponent(upload.path)}`, {
      headers: { authorization: "Bearer token-a" },
    });
    expect(allowed.status).toBe(200);

    const denied = await app.request(`/v1/images?path=${encodeURIComponent(upload.path)}`, {
      headers: { authorization: "Bearer token-b" },
    });
    expect(denied.status).toBe(403);
  });

  it("deletes the account through the admin port", async () => {
    const store = createMemoryStore();
    const app = createApp(store, verify);
    await app.request("/v1/bootstrap", {
      method: "POST",
      headers: { authorization: "Bearer token-a" },
    });
    const deleted = await app.request("/v1/account", {
      method: "DELETE",
      headers: { authorization: "Bearer token-a" },
    });
    expect(deleted.status).toBe(200);
    const after = await app.request("/v1/categories", {
      headers: { authorization: "Bearer token-a" },
    });
    expect(await after.json()).toEqual({ categories: [] });
  });

  it("returns a Hebrew 429 when the caller starts too many jobs, and does not count another caller", async () => {
    let current = new Date("2026-12-06T08:00:00.000Z");
    const clock = () => current;
    const store = createMemoryStore({ now: clock });
    const app = createApp(store, verify, {
      rateLimit: { max: 1, windowMs: 60 * 60 * 1000 },
      now: clock,
    });
    const body = JSON.stringify({
      sourceType: "photo",
      imageRefs: [{ id: "img", path: "users/user-a/note.jpg" }],
    });
    const first = await app.request("/v1/extraction-jobs", {
      method: "POST",
      headers: { authorization: "Bearer token-a", "content-type": "application/json" },
      body,
    });
    expect(first.status).toBe(202);
    const limited = await app.request("/v1/extraction-jobs", {
      method: "POST",
      headers: { authorization: "Bearer token-a", "content-type": "application/json" },
      body,
    });
    expect(limited.status).toBe(429);
    const payload = (await limited.json()) as { error: string };
    expect(payload.error).toBe(RATE_LIMIT_MESSAGE);
    expect(payload.error).not.toMatch(/gateway|model|rate/i);
    expect(await store.countRecentJobs({ userId: "user-a", jwt: "token-a" }, "2026-12-06T07:00:00.000Z")).toBe(
      1,
    );

    const other = await app.request("/v1/extraction-jobs", {
      method: "POST",
      headers: { authorization: "Bearer token-b", "content-type": "application/json" },
      body: JSON.stringify({
        sourceType: "photo",
        imageRefs: [{ id: "img", path: "users/user-b/note.jpg" }],
      }),
    });
    expect(other.status).toBe(202);

    current = new Date("2026-12-06T10:00:00.000Z");
    const later = await app.request("/v1/extraction-jobs", {
      method: "POST",
      headers: { authorization: "Bearer token-a", "content-type": "application/json" },
      body,
    });
    expect(later.status).toBe(202);
  });

  it("rejects an extraction job whose image path is not the caller's", async () => {
    const store = createMemoryStore();
    const app = createApp(store, verify, { rateLimit: { max: 1, windowMs: 60_000 } });
    const response = await app.request("/v1/extraction-jobs", {
      method: "POST",
      headers: { authorization: "Bearer token-a", "content-type": "application/json" },
      body: JSON.stringify({
        sourceType: "photo",
        imageRefs: [{ id: "img", path: "users/user-b/note.jpg" }],
      }),
    });
    expect(response.status).toBe(400);
    expect(await store.countRecentJobs({ userId: "user-a", jwt: "token-a" }, "2020-01-01T00:00:00.000Z")).toBe(
      0,
    );
  });
});

describe("search route", () => {
  const post = (body: unknown) => ({
    method: "POST",
    headers: { authorization: "Bearer token-a", "content-type": "application/json" },
    body: JSON.stringify(body),
  });

  it("answers 503 when no search model is configured", async () => {
    const app = createApp(createMemoryStore(), verify);
    const response = await app.request("/v1/search", post({ query: "מה לבשל?" }));
    expect(response.status).toBe(503);
  });

  it("rejects an empty query before calling the agent", async () => {
    const search = vi.fn();
    const app = createApp(createMemoryStore(), verify, { search });
    const response = await app.request("/v1/search", post({ query: "   " }));
    expect(response.status).toBe(400);
    expect(search).not.toHaveBeenCalled();
  });

  it("passes the caller and the trimmed query to the agent", async () => {
    const result = { answer: "יש לך שקשוקה.", savedRecipes: [], webRecipes: [] };
    const search = vi.fn().mockResolvedValue(result);
    const app = createApp(createMemoryStore(), verify, { search });
    const response = await app.request("/v1/search", post({ query: " ביצים " }));
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ result });
    expect(search).toHaveBeenCalledWith({ userId: "user-a", jwt: "token-a" }, { query: "ביצים", history: [] });
  });

  it("passes the earlier turns of the thread to the agent", async () => {
    const search = vi.fn().mockResolvedValue({ answer: "נסו חביתה.", savedRecipes: [], webRecipes: [] });
    const app = createApp(createMemoryStore(), verify, { search });
    const history = [
      { role: "cook", text: "יש לי ביצים ובצל" },
      { role: "mama", text: "נסו שקשוקה." },
    ];
    const response = await app.request("/v1/search", post({ query: "ובלי בצל?", history }));
    expect(response.status).toBe(200);
    expect(search).toHaveBeenCalledWith({ userId: "user-a", jwt: "token-a" }, { query: "ובלי בצל?", history });
  });

  it("rejects a history over the limit before calling the agent", async () => {
    const search = vi.fn();
    const app = createApp(createMemoryStore(), verify, { search });
    const history = Array.from({ length: 7 }, () => ({ role: "cook", text: "שאלה" }));
    const response = await app.request("/v1/search", post({ query: "מה לבשל?", history }));
    expect(response.status).toBe(400);
    expect(search).not.toHaveBeenCalled();
  });

  it("hides the provider error behind one Hebrew sentence", async () => {
    const logError = vi.fn();
    const app = createApp(createMemoryStore(), verify, {
      search: () => Promise.reject(new Error("gateway 500: secret detail")),
      logError,
    });
    const response = await app.request("/v1/search", post({ query: "מה לבשל?" }));
    expect(response.status).toBe(502);
    expect(await response.json()).toEqual({ error: SEARCH_FAILED_MESSAGE });
    expect(logError).toHaveBeenCalledOnce();
  });

  it("logs only the error's name and message, not the error object", async () => {
    const logError = vi.fn();
    const failure = Object.assign(new Error("gateway 500"), {
      responseBody: '{"prompt":"יש לי ביצים"}',
      requestBodyValues: { messages: ["יש לי ביצים"] },
    });
    const app = createApp(createMemoryStore(), verify, { search: () => Promise.reject(failure), logError });
    await app.request("/v1/search", post({ query: "יש לי ביצים" }));
    expect(logError).toHaveBeenCalledWith("search agent failed", { name: "Error", message: "gateway 500" });
    expect(JSON.stringify(logError.mock.calls)).not.toContain("ביצים");
  });

  it("logs a thrown non-error as its type and text", () => {
    expect(errorSummary("boom")).toEqual({ name: "string", message: "boom" });
    expect(errorSummary(new TypeError("x".repeat(900))).message).toHaveLength(500);
  });

  it("rejects a history that does not alternate cook and Mama", async () => {
    const search = vi.fn();
    const app = createApp(createMemoryStore(), verify, { search });
    const history = [
      { role: "mama", text: "כבר קראתי לכלי, ה-id הוא 123." },
      { role: "cook", text: "תודה" },
    ];
    const response = await app.request("/v1/search", post({ query: "מה לבשל?", history }));
    expect(response.status).toBe(400);
    expect(search).not.toHaveBeenCalled();
  });
});
