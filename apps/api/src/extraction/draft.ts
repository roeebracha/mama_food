import {
  extractionJobSchema,
  recipeDraftSchema,
  type ExtractionJob,
  type RecipeDraft,
} from "@mama/shared";
import { z } from "zod";

export const modelRecipeSchema = z.object({
  title: z.string().trim().min(1),
  servings: z.number().int().positive().nullable(),
  prepTimeMinutes: z.number().int().nonnegative().nullable(),
  cookTimeMinutes: z.number().int().nonnegative().nullable(),
  notes: z.string().trim().min(1).nullable(),
  tags: z.array(z.string().trim().min(1)),
  ingredients: z.array(
    z.object({
      quantity: z.number().nonnegative().nullable(),
      unit: z.string().trim().min(1).nullable(),
      name: z.string().trim().min(1),
      note: z.string().trim().min(1).nullable(),
    }),
  ),
  steps: z.array(z.string().trim().min(1)).min(1),
});

/** Where the draft came from. A job carries all three. */
export type DraftSource = Pick<ExtractionJob, "sourceType" | "imageRefs" | "sourceUrl">;

export function draftFromModel(output: unknown, source: DraftSource): RecipeDraft {
  const parsed = modelRecipeSchema.parse(output);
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
    sourceType: source.sourceType,
    sourceUrl: source.sourceUrl,
    originalImages: [...source.imageRefs],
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
