import { z } from "zod";

import { imageRefSchema } from "./image-ref";
import { sourceUrlSchema } from "./source-url";

export const sourceTypeSchema = z.enum([
  "handwritten",
  "screenshot",
  "photo",
  "manual",
  "link",
]);

/** Sources the cook picks a photo for. */
export const imageSourceTypeSchema = z.enum([
  "handwritten",
  "screenshot",
  "photo",
]);

/** Sources an extraction job can read: a photo, or a web page by its URL. */
export const extractableSourceTypeSchema = z.enum([
  ...imageSourceTypeSchema.options,
  "link",
]);

export const ingredientSchema = z.object({
  id: z.string().min(1),
  /** Null for a qualitative amount ("קמצוץ", "לפי הטעם"). */
  quantity: z.number().nonnegative().nullable(),
  /** Null when the name already carries the amount ("2 ביצים" is quantity 2, unit null). */
  unit: z.string().min(1).nullable(),
  name: z.string().min(1),
  note: z.string().min(1).nullable(),
});

export const stepSchema = z.object({
  id: z.string().min(1),
  order: z.number().int().positive(),
  text: z.string().min(1),
});

function isContiguousFromOne(orders: readonly number[]): boolean {
  const sorted = [...orders].sort((left, right) => left - right);
  return sorted.every((value, index) => value === index + 1);
}

export const stepsSchema = z.array(stepSchema).superRefine((steps, ctx) => {
  const orders = steps.map((step) => step.order);
  if (!isContiguousFromOne(orders)) {
    ctx.addIssue({
      code: "custom",
      message: "Step order must be 1..n with no gaps or duplicates",
      path: ["order"],
    });
  }
});

function rejectDuplicateStrings(
  values: readonly string[],
  ctx: z.RefinementCtx,
  path: string,
  message: string,
) {
  if (new Set(values).size !== values.length) {
    ctx.addIssue({ code: "custom", message, path: [path] });
  }
}

type ContentFields = {
  ingredients: readonly { id: string }[];
  categoryIds: readonly string[];
  tags: readonly string[];
  sourceType: string;
  sourceUrl: string | null;
};

function refineContent(value: ContentFields, ctx: z.RefinementCtx) {
  rejectDuplicateStrings(
    value.ingredients.map((ingredient) => ingredient.id),
    ctx,
    "ingredients",
    "Ingredient ids must be unique",
  );
  rejectDuplicateStrings(
    value.categoryIds,
    ctx,
    "categoryIds",
    "Category ids must be unique",
  );
  rejectDuplicateStrings(value.tags, ctx, "tags", "Tags must be unique");
  if (value.sourceUrl !== null && value.sourceType !== "link") {
    ctx.addIssue({
      code: "custom",
      message: "Only a link recipe has a source URL",
      path: ["sourceUrl"],
    });
  }
}

const recipeObjectSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  ingredients: z.array(ingredientSchema),
  steps: stepsSchema,
  servings: z.number().int().positive().nullable(),
  prepTimeMinutes: z.number().int().nonnegative().nullable(),
  cookTimeMinutes: z.number().int().nonnegative().nullable(),
  categoryIds: z.array(z.string().min(1)),
  tags: z.array(z.string().min(1)),
  sourceType: sourceTypeSchema,
  /** The page a `link` recipe came from. Older clients omit it. */
  sourceUrl: sourceUrlSchema.nullable().default(null),
  originalImages: z.array(imageRefSchema),
  notes: z.string().min(1).nullable(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});

export const recipeSchema = recipeObjectSchema.superRefine((recipe, ctx) => {
  refineContent(recipe, ctx);
  if (recipe.updatedAt < recipe.createdAt) {
    ctx.addIssue({
      code: "custom",
      message: "updatedAt is earlier than createdAt",
      path: ["updatedAt"],
    });
  }
});

/**
 * A recipe before it has an id and timestamps. Extraction jobs return this.
 * `omit` has to run on the object, before refinements are attached.
 */
export const recipeDraftSchema = recipeObjectSchema
  .omit({
    id: true,
    createdAt: true,
    updatedAt: true,
  })
  .superRefine((draft, ctx) => {
    refineContent(draft, ctx);
  });

export type SourceType = z.infer<typeof sourceTypeSchema>;
export type ImageSourceType = z.infer<typeof imageSourceTypeSchema>;
export type ExtractableSourceType = z.infer<typeof extractableSourceTypeSchema>;
export type Ingredient = z.infer<typeof ingredientSchema>;
export type Step = z.infer<typeof stepSchema>;
export type Recipe = z.infer<typeof recipeSchema>;
export type RecipeDraft = z.infer<typeof recipeDraftSchema>;
