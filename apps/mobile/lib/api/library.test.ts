import { recipeSchema } from "@mama/shared";
import { describe, expect, it, vi } from "vitest";

import { apiJson, createRecipe, loadLibrary } from "./library";

const now = "2026-12-06T08:00:00.000Z";
const recipe = recipeSchema.parse({
  id: "11111111-1111-4111-8111-111111111111",
  title: "שקשוקה",
  servings: 2,
  prepTimeMinutes: 10,
  cookTimeMinutes: null,
  categoryIds: ["22222222-2222-4222-8222-222222222222"],
  tags: [],
  sourceType: "manual",
  originalImages: [],
  notes: null,
  createdAt: now,
  updatedAt: now,
  ingredients: [],
  steps: [{ id: "33333333-3333-4333-8333-333333333333", order: 1, text: "לטגן." }],
});

describe("library api client", () => {
  it("sends the user token and reads a recipe back", async () => {
    vi.stubEnv("EXPO_PUBLIC_API_URL", "https://api.example.test");
    const fetchImpl = vi.fn(async (_url: string, init?: RequestInit) => {
      expect(init?.headers).toMatchObject({ authorization: "Bearer token-a" });
      return new Response(JSON.stringify({ recipe }), { status: 201 });
    });
    const saved = await createRecipe("token-a", recipe, fetchImpl as typeof fetch);
    expect(saved.title).toBe("שקשוקה");
    vi.unstubAllEnvs();
  });

  it("bootstraps before listing", async () => {
    vi.stubEnv("EXPO_PUBLIC_API_URL", "https://api.example.test");
    const paths: string[] = [];
    const fetchImpl = vi.fn(async (url: string) => {
      paths.push(String(url));
      if (String(url).endsWith("/v1/recipes")) {
        return new Response(JSON.stringify({ recipes: [recipe] }), { status: 200 });
      }
      if (String(url).endsWith("/v1/categories")) {
        return new Response(
          JSON.stringify({
            categories: [{ id: "22222222-2222-4222-8222-222222222222", name: "שבת וחג", sortOrder: 1 }],
          }),
          { status: 200 },
        );
      }
      return new Response(JSON.stringify({ categories: [] }), { status: 200 });
    });
    const loaded = await loadLibrary("token-a", fetchImpl as typeof fetch);
    expect(paths[0]).toContain("/v1/bootstrap");
    expect(loaded.recipes).toHaveLength(1);
    vi.unstubAllEnvs();
  });

  it("surfaces an API error status", async () => {
    vi.stubEnv("EXPO_PUBLIC_API_URL", "https://api.example.test");
    const fetchImpl = vi.fn(
      async () => new Response(JSON.stringify({ error: "unauthorized" }), { status: 401 }),
    );
    await expect(apiJson("/v1/recipes", "nope", undefined, fetchImpl as typeof fetch)).rejects.toMatchObject({
      status: 401,
    });
    vi.unstubAllEnvs();
  });
});
