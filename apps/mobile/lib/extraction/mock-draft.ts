import {
  recipeDraftSchema,
  type ExtractableSourceType,
  type ImageRef,
  type RecipeDraft,
} from "@mama/shared";

/** A stand-in for the model. The note says so, in the draft itself. */
export function mockExtractedDraft(
  sourceType: ExtractableSourceType,
  images: readonly ImageRef[],
  categoryId: string | null,
): RecipeDraft {
  return recipeDraftSchema.parse({
    title: "שקשוקה מהפתק",
    servings: 4,
    prepTimeMinutes: 15,
    cookTimeMinutes: 25,
    categoryIds: categoryId ? [categoryId] : [],
    tags: ["טיוטה"],
    sourceType,
    originalImages: [...images],
    notes: "טיוטה לדוגמה. במערכת האמיתית המודל ימלא את זה מהתמונה, בשרת.",
    ingredients: [
      { id: "draft-ing-1", quantity: 6, unit: null, name: "עגבניות בשלות", note: null },
      { id: "draft-ing-2", quantity: 1, unit: null, name: "בצל", note: null },
      { id: "draft-ing-3", quantity: 3, unit: "כפות", name: "שמן זית", note: null },
      { id: "draft-ing-4", quantity: 6, unit: null, name: "ביצים", note: null },
      { id: "draft-ing-5", quantity: null, unit: null, name: "מלח", note: "לפי הטעם" },
    ],
    steps: [
      { id: "draft-step-1", order: 1, text: "מטגנים את הבצל בשמן עד שהוא שקוף." },
      { id: "draft-step-2", order: 2, text: "מוסיפים את העגבניות ומבשלים עד שנוצר רוטב." },
      { id: "draft-step-3", order: 3, text: "יוצרים גומות, שוברים ביצה לכל גומה, ומכסים עד שהחלבון מתייצב." },
    ],
  });
}
