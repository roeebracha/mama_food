import { recipeDraftSchema, type ExtractionJobStart, type RecipeDraft } from "@mama/shared";

/** A stand-in for the model. The note says so, in the draft itself. */
export function mockExtractedDraft(input: ExtractionJobStart, categoryId: string | null): RecipeDraft {
  const fromPage = input.sourceType === "link";
  return recipeDraftSchema.parse({
    title: fromPage ? "שקשוקה מהדף" : "שקשוקה מהפתק",
    servings: 4,
    prepTimeMinutes: 15,
    cookTimeMinutes: 25,
    categoryIds: categoryId ? [categoryId] : [],
    tags: ["טיוטה"],
    sourceType: input.sourceType,
    sourceUrl: fromPage ? input.sourceUrl : null,
    originalImages: fromPage ? [] : [...input.imageRefs],
    notes: fromPage
      ? "טיוטה לדוגמה. במערכת האמיתית השרת קורא את הדף וממלא את זה."
      : "טיוטה לדוגמה. במערכת האמיתית המודל ימלא את זה מהתמונה, בשרת.",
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
