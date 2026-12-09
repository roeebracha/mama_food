import { describe, expect, it } from "vitest";

import type { RecipeDraft } from "@mama/shared";

import { formFromDraft, recipeFromForm, type ReviewForm } from "./save-recipe";

const now = "2024-06-01T06:40:00.000Z";

function form(overrides: Partial<ReviewForm> = {}): ReviewForm {
  return {
    title: "שקשוקה",
    categoryId: "cat-weekday",
    notes: "",
    servings: "4",
    prepTime: "",
    cookTime: "",
    tags: [],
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
    sourceUrl: null,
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

  it("keeps prep time, cook time, and tags from the draft", () => {
    const draft: RecipeDraft = {
      title: "שקשוקה מהפתק",
      servings: 4,
      prepTimeMinutes: 15,
      cookTimeMinutes: 25,
      categoryIds: ["cat-grandma"],
      tags: ["טיוטה", "בוקר"],
      sourceType: "handwritten",
      sourceUrl: null,
      originalImages: [{ id: "img-1", path: "users/demo/imports/img-1.jpg" }],
      notes: null,
      ingredients: [{ id: "ing-1", quantity: 6, unit: null, name: "עגבניות", note: null }],
      steps: [{ id: "step-1", order: 1, text: "מטגנים בצל." }],
    };
    const result = recipeFromForm(formFromDraft(draft), "rec-new", now);
    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }
    expect(result.recipe.prepTimeMinutes).toBe(15);
    expect(result.recipe.cookTimeMinutes).toBe(25);
    expect(result.recipe.tags).toEqual(["טיוטה", "בוקר"]);
  });

  it("rejects a time that is not a whole number of minutes", () => {
    const result = recipeFromForm(form({ prepTime: "1.5" }), "rec-new", now);
    expect(result.ok).toBe(false);
    if (result.ok) {
      return;
    }
    expect(result.error).toContain("זמן ההכנה");
  });

  it("drops empty tags and duplicate tags", () => {
    const result = recipeFromForm(
      form({ tags: ["  שבת  ", "", "שבת", "  ", "בוקר"] }),
      "rec-new",
      now,
    );
    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }
    expect(result.recipe.tags).toEqual(["שבת", "בוקר"]);
  });
});
