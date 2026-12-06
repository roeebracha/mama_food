import { categorySchema, type Category } from "../category";

const categories = [
  { id: "cat-grandma", name: "של סבתא", sortOrder: 0 },
  { id: "cat-shabbat", name: "שבת וחג", sortOrder: 1 },
  { id: "cat-weekday", name: "מהיר ליום חול", sortOrder: 2 },
  { id: "cat-baking", name: "אפייה", sortOrder: 3 },
  { id: "cat-salads", name: "סלטים", sortOrder: 4 },
  { id: "cat-soups", name: "מרקים", sortOrder: 5 },
] as const;

export const mockCategories: Category[] = categories.map((category) =>
  categorySchema.parse(category),
);

/** Names and order seeded for a new account. Ids are assigned by the API. */
export const starterCategories: { name: string; sortOrder: number }[] = mockCategories.map(
  (category) => ({ name: category.name, sortOrder: category.sortOrder }),
);
