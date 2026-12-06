import {
  extractionJobSchema,
  recipeDraftSchema,
  type ExtractableSourceType,
  type ExtractionJob,
  type ImageRef,
  type RecipeDraft,
} from "@mama/shared";
import { z } from "zod";

import { normalizeModelOutput } from "./normalize";

export const modelRecipeSchema = z.object({
  title: z.string().trim().min(1).describe("Recipe title in the original language. Do not translate."),
  servings: z.number().int().positive().nullable().describe("Whole servings, or null."),
  prepTimeMinutes: z.number().int().nonnegative().nullable().describe("Prep minutes, or null."),
  cookTimeMinutes: z.number().int().nonnegative().nullable().describe("Cook minutes, or null."),
  notes: z.string().trim().min(1).nullable().describe("Note from the page, original language, or null."),
  tags: z.array(z.string().trim().min(1)).describe("Short tags in the original language. Empty if none."),
  ingredients: z
    .array(
      z.object({
        quantity: z.number().nonnegative().nullable().describe("Numeric amount, or null."),
        unit: z
          .string()
          .trim()
          .min(1)
          .nullable()
          .describe("Singular unit such as גרם, מיליליטר, כפית, כף, כוס, or null."),
        name: z.string().trim().min(1).describe("Ingredient name in the original language."),
        note: z.string().trim().min(1).nullable().describe("Qualifier such as קמצוץ, or null."),
      }),
    )
    .describe("Ingredient list. Do not invent items."),
  steps: z
    .array(z.string().trim().min(1))
    .min(1)
    .describe("Ordered cooking steps, one string each, in the original language."),
});

export function draftFromModel(
  output: unknown,
  sourceType: ExtractableSourceType,
  images: readonly ImageRef[],
): RecipeDraft {
  const parsed = modelRecipeSchema.parse(normalizeModelOutput(output));
  const tags: string[] = [];
  for (const tag of parsed.tags) {
    if (!tags.includes(tag)) {
      tags.push(tag);
    }
  }
  return recipeDraftSchema.parse({
    title: parsed.title,
    servings: parsed.servings,
    prepTimeMinutes: parsed.prepTimeMinutes,
    cookTimeMinutes: parsed.cookTimeMinutes,
    categoryIds: [],
    tags,
    sourceType,
    originalImages: [...images],
    notes: parsed.notes,
    ingredients: parsed.ingredients.map((ingredient) => ({
      ...ingredient,
      id: crypto.randomUUID(),
    })),
    steps: parsed.steps.map((text, index) => ({
      id: crypto.randomUUID(),
      order: index + 1,
      text,
    })),
  });
}

export function finishJob(job: ExtractionJob, draft: RecipeDraft): ExtractionJob {
  return extractionJobSchema.parse({
    ...job,
    status: "done",
    result: draft,
    error: null,
    updatedAt: new Date().toISOString(),
  });
}

export function failJob(job: ExtractionJob, error: string, at: Date = new Date()): ExtractionJob {
  const message = error.trim() || "extraction-failed";
  return extractionJobSchema.parse({
    ...job,
    status: "failed",
    result: null,
    error: message,
    updatedAt: at.toISOString(),
  });
}
