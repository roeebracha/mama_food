import { recipeSchema, type Recipe } from "@mama/shared";
import { describe, expect, it } from "vitest";

import { createApp } from "./app";
import { createMemoryStore } from "./memory-store";
import type { Caller } from "./store";

// Handler isolation. The store is in memory, keyed by the caller the test
// verify function returns. Postgres hiding the row is the pgTAP file
// supabase/tests/rls_cross_user_test.sql. A missing row must be 404: 403 would
// tell the other person the id exists, and 200 would hand them the recipe.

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

const authA = { authorization: "Bearer token-a" };
const authB = { authorization: "Bearer token-b" };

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

async function seedRecipe() {
  const app = createApp(createMemoryStore(), verify);
  const boot = await app.request("/v1/bootstrap", { method: "POST", headers: authA });
  const categoryId = ((await boot.json()) as { categories: { id: string }[] }).categories[0]?.id;
  if (!categoryId) {
    throw new Error("bootstrap returned no category");
  }
  const created = await app.request("/v1/recipes", {
    method: "POST",
    headers: { ...authA, "content-type": "application/json" },
    body: JSON.stringify(recipe(categoryId)),
  });
  const saved = ((await created.json()) as { recipe: Recipe }).recipe;
  return { app, categoryId, saved };
}

describe("cross-user isolation", () => {
  it("returns 404 when another user gets, patches, or deletes a recipe", async () => {
    const { app, categoryId, saved } = await seedRecipe();

    const got = await app.request(`/v1/recipes/${saved.id}`, { headers: authB });
    expect(got.status).toBe(404);
    expect(await got.json()).toEqual({ error: "not-found" });

    const patched = await app.request(`/v1/recipes/${saved.id}`, {
      method: "PATCH",
      headers: { ...authB, "content-type": "application/json" },
      body: JSON.stringify(recipe(categoryId, "גנוב")),
    });
    expect(patched.status).toBe(404);
    expect(await patched.json()).toEqual({ error: "not-found" });

    const removed = await app.request(`/v1/recipes/${saved.id}`, {
      method: "DELETE",
      headers: authB,
    });
    expect(removed.status).toBe(404);
    expect(await removed.json()).toEqual({ error: "not-found" });

    const listed = await app.request("/v1/recipes", { headers: authB });
    expect(listed.status).toBe(200);
    expect(await listed.json()).toEqual({ recipes: [] });

    const still = await app.request(`/v1/recipes/${saved.id}`, { headers: authA });
    expect(still.status).toBe(200);
    const owned = ((await still.json()) as { recipe: Recipe }).recipe;
    expect(owned.title).toBe("שקשוקה");
    expect(owned.id).toBe(saved.id);
  });

  it("returns 404 when another user renames or deletes a category", async () => {
    const { app, categoryId } = await seedRecipe();

    const renamed = await app.request(`/v1/categories/${categoryId}`, {
      method: "PATCH",
      headers: { ...authB, "content-type": "application/json" },
      body: JSON.stringify({ name: "גנוב" }),
    });
    expect(renamed.status).toBe(404);
    expect(await renamed.json()).toEqual({ error: "not-found" });

    const removed = await app.request(`/v1/categories/${categoryId}`, {
      method: "DELETE",
      headers: authB,
    });
    expect(removed.status).toBe(404);
    expect(await removed.json()).toEqual({ error: "not-found" });

    const owned = await app.request("/v1/categories", { headers: authA });
    const categories = ((await owned.json()) as { categories: { id: string; name: string }[] }).categories;
    expect(categories.some((category) => category.id === categoryId && category.name === "של סבתא")).toBe(
      true,
    );
  });

  it("rejects a recipe that cites another user's category", async () => {
    const { app, categoryId } = await seedRecipe();
    const created = await app.request("/v1/recipes", {
      method: "POST",
      headers: { ...authB, "content-type": "application/json" },
      body: JSON.stringify(recipe(categoryId, "גנוב")),
    });
    expect(created.status).toBe(400);
    expect(await created.json()).toEqual({ error: "unknown-category" });

    const hidden = await app.request("/v1/recipes", { headers: authB });
    expect(await hidden.json()).toEqual({ recipes: [] });

    const owned = await app.request("/v1/recipes", { headers: authA });
    const recipes = ((await owned.json()) as { recipes: Recipe[] }).recipes;
    expect(recipes.map((item) => item.title)).toEqual(["שקשוקה"]);
  });

  it("returns 404 when another user reads an extraction job", async () => {
    const app = createApp(createMemoryStore(), verify);
    const started = await app.request("/v1/extraction-jobs", {
      method: "POST",
      headers: { ...authA, "content-type": "application/json" },
      body: JSON.stringify({
        sourceType: "handwritten",
        imageRefs: [{ id: "img-1", path: "users/user-a/note.jpg" }],
      }),
    });
    expect(started.status).toBe(202);
    const job = ((await started.json()) as { job: { id: string } }).job;

    const hidden = await app.request(`/v1/extraction-jobs/${job.id}`, { headers: authB });
    expect(hidden.status).toBe(404);
    expect(await hidden.json()).toEqual({ error: "not-found" });

    const owned = await app.request(`/v1/extraction-jobs/${job.id}`, { headers: authA });
    expect(owned.status).toBe(200);
    expect(((await owned.json()) as { job: { id: string; status: string } }).job).toMatchObject({
      id: job.id,
      status: "queued",
    });
  });

  it("does not sign a read URL for another user's object path", async () => {
    const app = createApp(createMemoryStore(), verify);
    const path = "users/user-a/recipes/note.jpg";
    const query = `/v1/images?path=${encodeURIComponent(path)}`;

    const allowed = await app.request(query, { headers: authA });
    expect(allowed.status).toBe(200);
    expect(await allowed.json()).toEqual({
      signedUrl: `https://read.example.test/${path}`,
    });

    const denied = await app.request(query, { headers: authB });
    expect(denied.status).toBe(403);
    expect(await denied.json()).toEqual({ error: "forbidden" });

    const traversed = await app.request(
      `/v1/images?path=${encodeURIComponent("users/user-b/../user-a/note.jpg")}`,
      { headers: authB },
    );
    expect(traversed.status).toBe(403);
    expect(await traversed.json()).toEqual({ error: "forbidden" });
  });
});
