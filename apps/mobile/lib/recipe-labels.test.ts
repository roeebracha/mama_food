import type { Ingredient } from "@mama/shared";
import { describe, expect, it } from "vitest";

import { formatDuration, formatIngredient } from "./recipe-labels";

function ingredient(overrides: Partial<Ingredient>): Ingredient {
  return {
    id: "ing",
    name: "מלח",
    quantity: null,
    unit: null,
    note: null,
    ...overrides,
  };
}

describe("formatIngredient", () => {
  it("prints a counted unit, a bare count, and a note without a number", () => {
    expect(formatIngredient(ingredient({ name: "שעועית", quantity: 500, unit: "גרם" }))).toBe(
      "500 גרם שעועית",
    );
    expect(formatIngredient(ingredient({ name: "ביצים", quantity: 4 }))).toBe("4 ביצים");
    expect(formatIngredient(ingredient({ name: "מלח", note: "לפי הטעם" }))).toBe("מלח · לפי הטעם");
  });
});

describe("formatDuration", () => {
  it("uses hours once the time reaches an hour", () => {
    expect(formatDuration(25)).toBe("25 דק׳");
    expect(formatDuration(90)).toBe("1 שע׳ 30 דק׳");
    expect(formatDuration(720)).toBe("12 שע׳");
  });
});
