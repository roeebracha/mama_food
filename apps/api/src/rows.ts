import { extractionJobSchema, recipeSchema, type ExtractionJob, type Recipe } from "@mama/shared";

function asIso(value: string): string {
  return new Date(value).toISOString();
}

type RecipeRow = {
  id: string;
  title: string;
  servings: number | null;
  prep_time_minutes: number | null;
  cook_time_minutes: number | null;
  source_type: Recipe["sourceType"];
  source_url?: string | null;
  notes: string | null;
  tags: string[];
  created_at: string;
  updated_at: string;
};

type IngredientRow = {
  id: string;
  position: number;
  quantity: number | string | null;
  unit: string | null;
  name: string;
  note: string | null;
};

type StepRow = { id: string; order: number; text: string };
type ImageRow = { id: string; path: string };

export type EmbeddedRecipeRow = RecipeRow & {
  ingredients: IngredientRow[] | null;
  steps: StepRow[] | null;
  recipe_categories: { category_id: string }[] | null;
  recipe_images: ImageRow[] | null;
};

export function recipeFromEmbedded(row: EmbeddedRecipeRow): Recipe {
  return recipeFromRows(
    row,
    row.ingredients ?? [],
    row.steps ?? [],
    (row.recipe_categories ?? []).map((link) => link.category_id),
    row.recipe_images ?? [],
  );
}

export function recipeFromRows(
  row: RecipeRow,
  ingredients: IngredientRow[],
  steps: StepRow[],
  categoryIds: string[],
  images: ImageRow[],
): Recipe {
  return recipeSchema.parse({
    id: row.id,
    title: row.title,
    servings: row.servings,
    prepTimeMinutes: row.prep_time_minutes,
    cookTimeMinutes: row.cook_time_minutes,
    sourceType: row.source_type,
    sourceUrl: row.source_url ?? null,
    notes: row.notes,
    tags: row.tags,
    categoryIds,
    createdAt: asIso(row.created_at),
    updatedAt: asIso(row.updated_at),
    ingredients: [...ingredients]
      .sort((left, right) => left.position - right.position)
      .map((ingredient) => ({
        id: ingredient.id,
        quantity: ingredient.quantity === null ? null : Number(ingredient.quantity),
        unit: ingredient.unit,
        name: ingredient.name,
        note: ingredient.note,
      })),
    steps: [...steps]
      .sort((left, right) => left.order - right.order)
      .map((step) => ({ id: step.id, order: step.order, text: step.text })),
    originalImages: images.map((image) => ({ id: image.id, path: image.path })),
  });
}

export function jobFromRow(row: {
  id: string;
  status: ExtractionJob["status"];
  source_type: ExtractionJob["sourceType"];
  source_path: string | null;
  source_url?: string | null;
  result: unknown;
  error: string | null;
  created_at: string;
  updated_at: string;
}): ExtractionJob {
  return extractionJobSchema.parse({
    id: row.id,
    status: row.status,
    sourceType: row.source_type,
    imageRefs: row.source_path === null ? [] : [{ id: row.id, path: row.source_path }],
    sourceUrl: row.source_url ?? null,
    result: row.result ?? null,
    error: row.error,
    createdAt: asIso(row.created_at),
    updatedAt: asIso(row.updated_at),
  });
}
