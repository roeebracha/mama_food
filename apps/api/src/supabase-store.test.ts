import type { SupabaseClient } from "@supabase/supabase-js";
import { describe, expect, it } from "vitest";

import type { Caller } from "./store";
import { createSupabaseStore } from "./supabase-store";

const caller: Caller = { userId: "user-a", jwt: "token-a" };

const embedded = {
  id: "11111111-1111-4111-8111-111111111111",
  title: "שקשוקה",
  servings: 2,
  prep_time_minutes: 10,
  cook_time_minutes: null,
  source_type: "manual",
  notes: null,
  tags: ["בוקר"],
  created_at: "2026-12-06T08:00:00.000Z",
  updated_at: "2026-12-06T08:00:00.000Z",
  ingredients: [
    {
      id: "22222222-2222-4222-8222-222222222222",
      position: 1,
      quantity: "1.5",
      unit: "כוס",
      name: "עגבניות",
      note: null,
    },
  ],
  steps: [{ id: "33333333-3333-4333-8333-333333333333", order: 1, text: "לטגן." }],
  recipe_categories: [{ category_id: "44444444-4444-4444-8444-444444444444" }],
  recipe_images: [{ id: "55555555-5555-4555-8555-555555555555", path: "users/a/note.jpg" }],
};

function listClient() {
  const calls: string[] = [];
  const query = {
    select(columns: string) {
      calls.push(`select:${columns}`);
      return query;
    },
    order() {
      calls.push("order");
      return Promise.resolve({ data: [embedded], error: null });
    },
  };
  return {
    calls,
    client: {
      from(table: string) {
        calls.push(`from:${table}`);
        return query;
      },
    },
  };
}

describe("supabase recipe reads", () => {
  it("lists recipes with one embedded select", async () => {
    const fake = listClient();
    const store = createSupabaseStore(
      async () => undefined,
      () => fake.client as unknown as SupabaseClient,
    );
    const recipes = await store.listRecipes(caller);
    expect(recipes).toHaveLength(1);
    expect(recipes[0]?.ingredients[0]?.quantity).toBe(1.5);
    expect(fake.calls.filter((call) => call.startsWith("from:"))).toEqual(["from:recipes"]);
    expect(fake.calls.filter((call) => call.startsWith("select:"))).toHaveLength(1);
    expect(fake.calls.some((call) => call.includes("ingredients(*)"))).toBe(true);
  });
});

describe("supabase category delete", () => {
  it("maps a foreign-key violation to in-use", async () => {
    const store = createSupabaseStore(async () => undefined, () => {
      return {
        from(table: string) {
          if (table === "recipe_categories") {
            return {
              select() {
                return { eq: () => Promise.resolve({ count: 0, error: null }) };
              },
            };
          }
          return {
            delete() {
              return {
                eq() {
                  return {
                    select: () =>
                      Promise.resolve({
                        data: null,
                        error: { code: "23503", message: "recipe_categories_category_id_fkey" },
                      }),
                  };
                },
              };
            },
          };
        },
      } as unknown as SupabaseClient;
    });
    expect(await store.deleteCategory(caller, "cat-1")).toBe("in-use");
  });
});

describe("extraction job writes", () => {
  it("uses the service role and always scopes the row to the caller", async () => {
    const userTables: string[] = [];
    const serviceOps: { op: string; payload: unknown; filters: string[] }[] = [];
    const row = {
      id: "11111111-1111-4111-8111-111111111111",
      status: "queued" as const,
      source_type: "photo" as const,
      source_path: "users/user-a/note.jpg",
      result: null,
      error: null,
      created_at: "2026-12-06T08:00:00.000Z",
      updated_at: "2026-12-06T08:00:00.000Z",
    };
    const store = createSupabaseStore(
      async () => undefined,
      () =>
        ({
          from(table: string) {
            userTables.push(table);
            throw new Error("user jwt must not write extraction jobs");
          },
        }) as unknown as SupabaseClient,
      () =>
        ({
          from() {
            return {
              insert(payload: unknown) {
                return {
                  select() {
                    return {
                      single: () => {
                        serviceOps.push({ op: "insert", payload, filters: [] });
                        return Promise.resolve({ data: row, error: null });
                      },
                    };
                  },
                };
              },
              update(payload: unknown) {
                const filters: string[] = [];
                const query = {
                  eq(column: string, value: string) {
                    filters.push(`${column}=${value}`);
                    return query;
                  },
                  in(column: string, values: string[]) {
                    filters.push(`${column} in ${values.join(",")}`);
                    return query;
                  },
                  then(
                    onFulfilled: (value: { error: null }) => unknown,
                    onRejected?: (reason: unknown) => unknown,
                  ) {
                    serviceOps.push({ op: "update", payload, filters: [...filters] });
                    return Promise.resolve({ error: null }).then(onFulfilled, onRejected);
                  },
                };
                return query;
              },
            };
          },
        }) as unknown as SupabaseClient,
    );

    const job = await store.startJob(caller, {
      sourceType: "photo",
      imageId: "img",
      path: "users/user-a/note.jpg",
    });
    await store.saveJob(caller, {
      ...job,
      status: "processing",
      updatedAt: job.updatedAt,
    });

    expect(userTables).toEqual([]);
    expect(serviceOps[0]).toMatchObject({
      op: "insert",
      payload: {
        user_id: "user-a",
        status: "queued",
        source_type: "photo",
        source_path: "users/user-a/note.jpg",
      },
    });
    expect(serviceOps[1]?.op).toBe("update");
    expect(serviceOps[1]?.filters).toEqual([
      "id=11111111-1111-4111-8111-111111111111",
      "user_id=user-a",
      "status in queued,processing",
    ]);
  });
});
