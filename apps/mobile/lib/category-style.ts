import { categoryColor, type CategoryColor } from "./design-tokens";

/** Lucide glyph names a category tile can show (mapped to components in category-tile.tsx). */
export type CategoryGlyph = "cooking-pot" | "wine" | "timer" | "croissant" | "salad" | "soup" | "utensils";

type CategoryStyle = { color: CategoryColor; glyph: CategoryGlyph };

/**
 * The starter categories (created at sign-up) own the six design-system colors and glyphs.
 * Any other category gets a color derived from its id and a generic glyph, until the
 * category editor lets the cook choose (ADR-023).
 */
const STARTERS: Record<string, CategoryStyle> = {
  "של סבתא": { color: "grandma", glyph: "cooking-pot" },
  "שבת וחג": { color: "shabbat", glyph: "wine" },
  "מהיר ליום חול": { color: "weekday", glyph: "timer" },
  "אפייה": { color: "baking", glyph: "croissant" },
  "סלטים": { color: "salads", glyph: "salad" },
  "מרקים": { color: "soups", glyph: "soup" },
};

export function categoryStyle(category: { id: string; name: string }): CategoryStyle {
  return STARTERS[category.name.trim()] ?? { color: categoryColor(category.id), glyph: "utensils" };
}
