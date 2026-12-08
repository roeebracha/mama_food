import { starterCategories } from "@mama/shared";
import { describe, expect, it } from "vitest";

import { categoryStyle } from "./category-style";

describe("categoryStyle", () => {
  it("gives each starter category its own color and glyph", () => {
    const styles = starterCategories.map((starter, index) => categoryStyle({ id: `starter-${index}`, name: starter.name }));
    expect(new Set(styles.map((style) => style.color)).size).toBe(starterCategories.length);
    expect(styles.every((style) => style.glyph !== "utensils")).toBe(true);
  });

  it("keeps a custom category's color stable and uses the generic glyph", () => {
    const custom = { id: "custom-1", name: "ארוחות בוקר" };
    expect(categoryStyle(custom)).toEqual(categoryStyle({ ...custom }));
    expect(categoryStyle(custom).glyph).toBe("utensils");
  });
});
