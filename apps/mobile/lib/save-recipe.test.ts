import { describe, expect, it } from "vitest";

import { recipeFromForm, type ReviewForm } from "./save-recipe";

const now = "2024-06-01T06:40:00.000Z";

function form(overrides: Partial<ReviewForm> = {}): ReviewForm {
  return {
    title: "שקשוקה",
    categoryId: "cat-weekday",
    notes: "",
    servings: "4",
    ingredients: [
      { id: "ing-1", quantity: "6", unit: "", name: "עגבניות", note: "" },
      { id: "ing-2", quantity: "", unit: "", name: "מלח", note: "לפי הטעם" },
    ],
    steps: [
      { id: "step-1", text: "  מטגנים בצל.  " },
      { id: "step-2", text: "   " },
      { id: "step-3", text: "מוסיפים ביצים." },
    ],
    sourceType: "handwritten",
    images: [{ id: "img-1", path: "users/demo/imports/img-1.jpg" }],
    ...overrides,
  };
}

describe("recipeFromForm", () => {
  it("builds a recipe, drops blank steps, and accepts a decimal comma", () => {
    const result = recipeFromForm(
      form({
        ingredients: [
          { id: "ing-1", quantity: "0,5", unit: "כפית", name: "כמון", note: "" },
        ],
      }),
      "rec-new",
      now,
    );
    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }
    expect(result.recipe.steps.map((step) => step.order)).toEqual([1, 2]);
    expect(result.recipe.ingredients[0]?.quantity).toBe(0.5);
    expect(result.recipe.notes).toBeNull();
  });

  it("requires a title, a category, and a step", () => {
    expect(recipeFromForm(form({ title: "  " }), "rec-new", now)).toMatchObject({
      ok: false,
    });
    expect(recipeFromForm(form({ categoryId: null }), "rec-new", now)).toMatchObject({
      ok: false,
    });
    expect(
      recipeFromForm(form({ steps: [{ id: "step-1", text: "  " }] }), "rec-new", now),
    ).toMatchObject({ ok: false });
  });
});
