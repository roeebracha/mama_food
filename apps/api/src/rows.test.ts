import { describe, expect, it } from "vitest";

import { jobFromRow, recipeFromRows } from "./rows";

describe("row mapping", () => {
  it("turns numeric strings from Postgres into a recipe", () => {
    const recipe = recipeFromRows(
      {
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
      },
      [
        {
          id: "22222222-2222-4222-8222-222222222222",
          position: 1,
          quantity: "1.5",
          unit: "כוס",
          name: "עגבניות",
          note: null,
        },
      ],
      [{ id: "33333333-3333-4333-8333-333333333333", order: 1, text: "לטגן." }],
      ["44444444-4444-4444-8444-444444444444"],
      [{ id: "55555555-5555-4555-8555-555555555555", path: "users/a/note.jpg" }],
    );
    expect(recipe.ingredients[0]?.quantity).toBe(1.5);
    expect(recipe.categoryIds).toEqual(["44444444-4444-4444-8444-444444444444"]);
  });

  it("maps a queued job with a storage path", () => {
    const job = jobFromRow({
      id: "66666666-6666-4666-8666-666666666666",
      status: "queued",
      source_type: "photo",
      source_path: "users/a/note.jpg",
      result: null,
      error: null,
      created_at: "2026-12-06T08:00:00.000Z",
      updated_at: "2026-12-06T08:00:00.000Z",
    });
    expect(job.imageRefs[0]?.path).toBe("users/a/note.jpg");
    expect(job.result).toBeNull();
  });
});
