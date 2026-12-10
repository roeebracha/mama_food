import { describe, expect, it } from "vitest";

import { extractionJobSchema, extractionJobStartSchema } from "./extraction-job";
import { recipeDraftSchema, recipeSchema, type Recipe } from "./recipe";
import { SOURCE_URL_MAX_LENGTH, sourceUrlSchema } from "./source-url";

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
    sourceUrl: null,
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

  it("keeps a page only on a link recipe", () => {
    expect(
      recipeSchema.parse(
        recipe({ sourceType: "link", sourceUrl: "https://example.com/recipe" }),
      ).sourceUrl,
    ).toBe("https://example.com/recipe");
    expect(
      recipeSchema.safeParse(recipe({ sourceUrl: "https://example.com/recipe" })).success,
    ).toBe(false);
    // A recipe saved before links existed has no sourceUrl at all.
    const { sourceUrl: _sourceUrl, ...older } = recipe();
    expect(recipeSchema.parse(older).sourceUrl).toBeNull();
  });
});

describe("recipeDraftSchema", () => {
  it("does not require id or timestamps", () => {
    const { id: _id, createdAt: _createdAt, updatedAt: _updatedAt, ...draft } = recipe();
    expect(recipeDraftSchema.parse(draft).title).toBe("שקשוקה");
  });
});

describe("sourceUrlSchema", () => {
  it("accepts an http or https page", () => {
    expect(sourceUrlSchema.parse("https://example.com/recipe")).toBe(
      "https://example.com/recipe",
    );
    expect(sourceUrlSchema.parse("  http://example.com/recipe  ")).toBe(
      "http://example.com/recipe",
    );
  });

  it("rejects anything that is not a web page", () => {
    for (const value of [
      "",
      "example.com/recipe",
      "file:///etc/passwd",
      "javascript:alert(1)",
      "data:text/html,<p>x</p>",
    ]) {
      expect(sourceUrlSchema.safeParse(value).success).toBe(false);
    }
  });

  it("rejects a page that carries a user name or a password", () => {
    expect(sourceUrlSchema.safeParse("https://user@example.com/recipe").success).toBe(false);
    expect(sourceUrlSchema.safeParse("https://user:pass@example.com/recipe").success).toBe(
      false,
    );
  });

  it("rejects a page too long to store and log", () => {
    const tail = "a".repeat(SOURCE_URL_MAX_LENGTH);
    expect(sourceUrlSchema.safeParse(`https://example.com/${tail}`).success).toBe(false);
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

  it("rejects a source it cannot read, and an image job with no image", () => {
    expect(extractionJobSchema.safeParse(job({ sourceType: "manual" })).success).toBe(false);
    expect(extractionJobSchema.safeParse(job({ imageRefs: [] })).success).toBe(false);
  });

  it("reads a link job from a page, and an image job from a photo", () => {
    const link = job({
      sourceType: "link",
      imageRefs: [],
      sourceUrl: "https://example.com/recipe",
    });
    expect(extractionJobSchema.parse(link).sourceUrl).toBe("https://example.com/recipe");
    // A link job with no page, or with a photo as well, is not one source.
    expect(extractionJobSchema.safeParse(job({ sourceType: "link" })).success).toBe(false);
    expect(
      extractionJobSchema.safeParse({ ...link, imageRefs: [{ id: "img-1", path: "users/u/a.jpg" }] })
        .success,
    ).toBe(false);
    // Only a link job carries a page.
    expect(
      extractionJobSchema.safeParse(job({ sourceUrl: "https://example.com/recipe" })).success,
    ).toBe(false);
  });
});

describe("extractionJobStartSchema", () => {
  const image = { id: "img-1", path: "users/user-a/note.jpg" };

  it("starts a job from one photo or from one page", () => {
    expect(extractionJobStartSchema.parse({ sourceType: "photo", imageRefs: [image] })).toEqual({
      sourceType: "photo",
      imageRefs: [image],
    });
    expect(
      extractionJobStartSchema.parse({ sourceType: "link", sourceUrl: "https://example.com/r" }),
    ).toEqual({ sourceType: "link", sourceUrl: "https://example.com/r" });
  });

  it("rejects a link without a page, a photo without exactly one image, and a page URL that is not web", () => {
    expect(extractionJobStartSchema.safeParse({ sourceType: "link" }).success).toBe(false);
    expect(extractionJobStartSchema.safeParse({ sourceType: "link", imageRefs: [image] }).success).toBe(false);
    expect(extractionJobStartSchema.safeParse({ sourceType: "photo", imageRefs: [] }).success).toBe(false);
    expect(
      extractionJobStartSchema.safeParse({ sourceType: "photo", imageRefs: [image, image] }).success,
    ).toBe(false);
    expect(
      extractionJobStartSchema.safeParse({ sourceType: "link", sourceUrl: "ftp://example.com/r" }).success,
    ).toBe(false);
  });
});
