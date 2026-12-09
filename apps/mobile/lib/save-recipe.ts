import { recipeSchema, type Recipe, type RecipeDraft, type SourceType } from "@mama/shared";

import { createId } from "./ids";

export type IngredientForm = {
  id: string;
  quantity: string;
  unit: string;
  name: string;
  note: string;
};

export type StepForm = {
  id: string;
  text: string;
};

export type ReviewForm = {
  title: string;
  categoryId: string | null;
  notes: string;
  servings: string;
  /** Minutes, as typed. Empty means unknown. */
  prepTime: string;
  /** Minutes, as typed. Empty means unknown. */
  cookTime: string;
  tags: string[];
  ingredients: IngredientForm[];
  steps: StepForm[];
  sourceType: SourceType;
  /** Kept from the draft so a link recipe saves the page it came from. */
  sourceUrl: string | null;
  images: { id: string; path: string }[];
};

export function emptyIngredient(): IngredientForm {
  return { id: createId("ing"), quantity: "", unit: "", name: "", note: "" };
}

export function emptyStep(): StepForm {
  return { id: createId("step"), text: "" };
}

export function formFromDraft(draft: RecipeDraft): ReviewForm {
  return {
    title: draft.title,
    categoryId: draft.categoryIds[0] ?? null,
    notes: draft.notes ?? "",
    servings: draft.servings === null ? "" : String(draft.servings),
    prepTime: draft.prepTimeMinutes === null ? "" : String(draft.prepTimeMinutes),
    cookTime: draft.cookTimeMinutes === null ? "" : String(draft.cookTimeMinutes),
    tags: [...draft.tags],
    ingredients: draft.ingredients.map((ingredient) => ({
      id: ingredient.id,
      quantity: ingredient.quantity === null ? "" : String(ingredient.quantity),
      unit: ingredient.unit ?? "",
      name: ingredient.name,
      note: ingredient.note ?? "",
    })),
    steps: [...draft.steps]
      .sort((left, right) => left.order - right.order)
      .map((step) => ({ id: step.id, text: step.text })),
    sourceType: draft.sourceType,
    sourceUrl: draft.sourceUrl,
    images: draft.originalImages.map((image) => ({ id: image.id, path: image.path })),
  };
}

function parseOptionalNumber(raw: string): { ok: true; value: number | null } | { ok: false } {
  const trimmed = raw.trim();
  if (!trimmed) {
    return { ok: true, value: null };
  }
  const value = Number(trimmed.replace(",", "."));
  if (!Number.isFinite(value) || value < 0) {
    return { ok: false };
  }
  return { ok: true, value };
}

/** Empty, or a non-negative whole number of minutes. Decimals are rejected. */
function parseOptionalMinutes(raw: string): { ok: true; value: number | null } | { ok: false } {
  const trimmed = raw.trim();
  if (!trimmed) {
    return { ok: true, value: null };
  }
  if (!/^\d+$/.test(trimmed)) {
    return { ok: false };
  }
  return { ok: true, value: Number(trimmed) };
}

function normalizeTags(tags: readonly string[]): string[] {
  const seen = new Set<string>();
  const unique: string[] = [];
  for (const tag of tags) {
    const trimmed = tag.trim();
    if (!trimmed || seen.has(trimmed)) {
      continue;
    }
    seen.add(trimmed);
    unique.push(trimmed);
  }
  return unique;
}

export function recipeFromForm(
  form: ReviewForm,
  id: string,
  now: string,
): { ok: true; recipe: Recipe } | { ok: false; error: string } {
  const title = form.title.trim();
  if (!title) {
    return { ok: false, error: "חסרה כותרת למתכון." };
  }
  if (!form.categoryId) {
    return { ok: false, error: "בחרו קטגוריה." };
  }

  const ingredients = [];
  for (const row of form.ingredients) {
    const name = row.name.trim();
    if (!name) {
      continue;
    }
    const quantity = parseOptionalNumber(row.quantity);
    if (!quantity.ok) {
      return { ok: false, error: `הכמות של "${name}" אינה מספר.` };
    }
    ingredients.push({
      id: row.id,
      quantity: quantity.value,
      unit: row.unit.trim() || null,
      name,
      note: row.note.trim() || null,
    });
  }
  if (ingredients.length === 0) {
    return { ok: false, error: "הוסיפו לפחות מצרך אחד עם שם." };
  }

  const steps = form.steps
    .filter((step) => step.text.trim().length > 0)
    .map((step, index) => ({
      id: step.id,
      order: index + 1,
      text: step.text.trim(),
    }));
  if (steps.length === 0) {
    return { ok: false, error: "הוסיפו לפחות שלב אחד." };
  }

  const servings = parseOptionalNumber(form.servings);
  if (!servings.ok || (servings.value !== null && !Number.isInteger(servings.value))) {
    return { ok: false, error: "מספר המנות צריך להיות מספר שלם." };
  }
  if (servings.value === 0) {
    return { ok: false, error: "מספר המנות צריך להיות לפחות 1, או להישאר ריק." };
  }

  const prepTime = parseOptionalMinutes(form.prepTime);
  if (!prepTime.ok) {
    return { ok: false, error: "זמן ההכנה צריך להיות מספר שלם של דקות, או להישאר ריק." };
  }
  const cookTime = parseOptionalMinutes(form.cookTime);
  if (!cookTime.ok) {
    return { ok: false, error: "זמן הבישול צריך להיות מספר שלם של דקות, או להישאר ריק." };
  }

  const parsed = recipeSchema.safeParse({
    id,
    title,
    ingredients,
    steps,
    servings: servings.value,
    prepTimeMinutes: prepTime.value,
    cookTimeMinutes: cookTime.value,
    categoryIds: [form.categoryId],
    tags: normalizeTags(form.tags),
    sourceType: form.sourceType,
    sourceUrl: form.sourceUrl,
    originalImages: form.images,
    notes: form.notes.trim() || null,
    createdAt: now,
    updatedAt: now,
  });
  if (!parsed.success) {
    return { ok: false, error: "המתכון לא עבר את בדיקת השמירה. בדקו כמויות ושלבי הכנה." };
  }
  return { ok: true, recipe: parsed.data };
}
