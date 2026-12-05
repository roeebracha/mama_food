import { describe, expect, it } from "vitest";

import { extractionJobSchema } from "./extraction-job";
import { recipeDraftSchema, recipeSchema, type Recipe } from "./recipe";

const createdAt = "2024-01-02T03:04:05.000Z";
const updatedAt = "2024-02-03T04:05:06.000Z";

function recipe(overrides: Partial<Recipe> = {}): Recipe {
  return {
    id: "rec-test",
    title: "שקשוקה",
    ingredients: [
      {
        id: "ing-1",
        quantity: 4,
        unit: null,
        name: "ביצים",
        note: null,
      },
    ],
    steps: [{ id: "step-1", order: 1, text: "מטגנים בצל." }],
    servings: 2,
    prepTimeMinutes: 10,
    cookTimeMinutes: null,
    categoryIds: ["cat-weekday"],
    tags: ["בוקר"],
    sourceType: "manual",
    originalImages: [],
    notes: null,
    createdAt,
    updatedAt,
    ...overrides,
  };
}

describe("recipeSchema", () => {
  it("accepts a recipe with a qualitative ingredient and no cook time", () => {
    const parsed = recipeSchema.parse(
      recipe({
        ingredients: [
          {
            id: "ing-1",
            quantity: null,
            unit: null,
            name: "מלח",
            note: "לפי הטעם",
          },
        ],
      }),
    );
    expect(parsed.ingredients[0]?.quantity).toBeNull();
    expect(parsed.cookTimeMinutes).toBeNull();
  });

  it("rejects an empty title", () => {
    const result = recipeSchema.safeParse(recipe({ title: "" }));
    expect(result.success).toBe(false);
  });

  it("rejects a negative quantity", () => {
    const result = recipeSchema.safeParse(
      recipe({
        ingredients: [
          {
            id: "ing-1",
            quantity: -1,
            unit: "גרם",
            name: "קמח",
            note: null,
          },
        ],
      }),
    );
    expect(result.success).toBe(false);
  });

  it("rejects an https image url and a local preview uri", () => {
    const https = recipeSchema.safeParse(
      recipe({
        originalImages: [
          {
            id: "img-1",
            path: "https://project.supabase.co/storage/v1/object/sign/recipes/a.jpg",
          },
        ],
      }),
    );
    const local = recipeSchema.safeParse(
      recipe({
        originalImages: [{ id: "img-1", path: "file:///tmp/note.jpg" }],
      }),
    );
    expect(https.success).toBe(false);
    expect(local.success).toBe(false);
    if (!https.success) {
      expect(https.error.issues.some((issue) => issue.message.includes("storage path"))).toBe(
        true,
      );
    }
  });

  it("accepts a bucket-relative path", () => {
    const parsed = recipeSchema.parse(
      recipe({
        originalImages: [
          { id: "img-1", path: "users/demo/recipes/rec-test/original.jpg" },
        ],
      }),
    );
    expect(parsed.originalImages[0]?.path).toContain("users/demo");
  });

  it("rejects step orders that skip or repeat", () => {
    const skipped = recipeSchema.safeParse(
      recipe({
        steps: [
          { id: "a", order: 1, text: "ראשון" },
          { id: "b", order: 3, text: "דילגנו על 2" },
        ],
      }),
    );
    const repeated = recipeSchema.safeParse(
      recipe({
        steps: [
          { id: "a", order: 1, text: "ראשון" },
          { id: "b", order: 1, text: "גם ראשון" },
        ],
      }),
    );
    expect(skipped.success).toBe(false);
    expect(repeated.success).toBe(false);
  });

  it("rejects updatedAt earlier than createdAt", () => {
    const result = recipeSchema.safeParse(
      recipe({ createdAt: updatedAt, updatedAt: createdAt }),
    );
    expect(result.success).toBe(false);
  });

  it("rejects an unknown source type", () => {
    const result = recipeSchema.safeParse(recipe({ sourceType: "whatsapp" as Recipe["sourceType"] }));
    expect(result.success).toBe(false);
  });
});

describe("recipeDraftSchema", () => {
  it("does not require id or timestamps", () => {
    const { id: _id, createdAt: _createdAt, updatedAt: _updatedAt, ...draft } = recipe();
    expect(recipeDraftSchema.parse(draft).title).toBe("שקשוקה");
  });
});

describe("extractionJobSchema", () => {
  const imageRefs = [{ id: "img-1", path: "users/demo/recipes/job/original.jpg" }];
  const { id: _id, createdAt: _createdAt, updatedAt: _updatedAt, ...draft } = recipe();

  function job(overrides: Record<string, unknown>) {
    return {
      id: "job-1",
      status: "queued",
      sourceType: "handwritten",
      imageRefs,
      result: null,
      error: null,
      createdAt,
      updatedAt,
      ...overrides,
    };
  }

  it("accepts queued and processing without a draft or an error", () => {
    expect(extractionJobSchema.parse(job({ status: "queued" })).status).toBe("queued");
    expect(extractionJobSchema.parse(job({ status: "processing" })).status).toBe("processing");
  });

  it("requires a draft when done, and an error when failed", () => {
    expect(extractionJobSchema.safeParse(job({ status: "done", result: null })).success).toBe(
      false,
    );
    expect(
      extractionJobSchema.parse(job({ status: "done", result: draft })).result?.title,
    ).toBe("שקשוקה");
    expect(extractionJobSchema.safeParse(job({ status: "failed", error: null })).success).toBe(
      false,
    );
    expect(
      extractionJobSchema.parse(job({ status: "failed", error: "לא הצלחנו לקרוא את הכתב" }))
        .error,
    ).toContain("הכתב");
  });

  it("rejects a draft before the job is done", () => {
    expect(
      extractionJobSchema.safeParse(job({ status: "processing", result: draft })).success,
    ).toBe(false);
  });

  it("rejects link and manual sources, and a job with no image", () => {
    expect(extractionJobSchema.safeParse(job({ sourceType: "link" })).success).toBe(false);
    expect(extractionJobSchema.safeParse(job({ sourceType: "manual" })).success).toBe(false);
    expect(extractionJobSchema.safeParse(job({ imageRefs: [] })).success).toBe(false);
  });
});
