import { extractionJobSchema, type ExtractionJob } from "@mama/shared";
import { describe, expect, it } from "vitest";

import { draftFromModel, failJob, finishJob } from "./draft";

const job: ExtractionJob = extractionJobSchema.parse({
  id: "11111111-1111-4111-8111-111111111111",
  status: "processing",
  sourceType: "handwritten",
  imageRefs: [{ id: "img", path: "users/user-a/note.jpg" }],
  result: null,
  error: null,
  createdAt: "2026-12-06T08:00:00.000Z",
  updatedAt: "2026-12-06T08:00:00.000Z",
});

describe("extraction draft", () => {
  it("accepts a model object only after it matches the recipe draft", () => {
    const done = finishJob(
      job,
      draftFromModel(
        {
          title: "שקשוקה",
          servings: 2,
          prepTimeMinutes: 10,
          cookTimeMinutes: null,
          notes: null,
          tags: ["בוקר", "בוקר"],
          ingredients: [{ quantity: 2, unit: null, name: "ביצים", note: null }],
          steps: ["לטגן."],
        },
        job.sourceType,
        job.imageRefs,
      ),
    );
    expect(done.status).toBe("done");
    expect(done.result?.title).toBe("שקשוקה");
    expect(done.result?.tags).toEqual(["בוקר"]);
    expect(done.result?.originalImages[0]?.path).toBe("users/user-a/note.jpg");
    expect(done.error).toBeNull();
  });

  it("normalizes Hebrew fractions, units, and ordered steps", () => {
    const draft = draftFromModel(
      {
        title: "  סלט  ",
        servings: "4 מנות",
        prepTimeMinutes: "10 דקות",
        cookTimeMinutes: null,
        notes: "",
        tags: ["שבת", "שבת"],
        ingredients: [
          { quantity: "חצי", unit: "כוסות", name: "בצל", note: null },
          { quantity: "2 כפות", unit: null, name: "שמן זית", note: null },
          { quantity: "1/2", unit: "כפית", name: "מלח", note: null },
          { quantity: "קמצוץ", unit: null, name: "פלפל", note: null },
          { quantity: 200, unit: "גר'", name: "עדשים", note: null },
          { quantity: "100", unit: 'מ"ל', name: "מים", note: null },
          { quantity: 1, unit: "חבילה", name: "עלי דפנה", note: null },
        ],
        steps: [
          { order: 2, text: "לבשל." },
          { order: 1, text: "לחתוך." },
        ],
      },
      job.sourceType,
      job.imageRefs,
    );
    expect(draft.title).toBe("סלט");
    expect(draft.servings).toBe(4);
    expect(draft.prepTimeMinutes).toBe(10);
    expect(draft.cookTimeMinutes).toBeNull();
    expect(draft.notes).toBeNull();
    expect(draft.tags).toEqual(["שבת"]);
    expect(draft.ingredients[0]).toMatchObject({ quantity: 0.5, unit: "כוס", name: "בצל" });
    expect(draft.ingredients[1]).toMatchObject({ quantity: 2, unit: "כף", name: "שמן זית" });
    expect(draft.ingredients[2]).toMatchObject({ quantity: 0.5, unit: "כפית", name: "מלח" });
    expect(draft.ingredients[3]).toMatchObject({ quantity: null, name: "פלפל", note: "קמצוץ" });
    expect(draft.ingredients[4]).toMatchObject({ quantity: 200, unit: "גרם" });
    expect(draft.ingredients[5]).toMatchObject({ quantity: 100, unit: "מיליליטר" });
    expect(draft.ingredients[6]).toMatchObject({ quantity: 1, unit: "חבילה" });
    expect(draft.steps.map((step) => step.text)).toEqual(["לחתוך.", "לבשל."]);
    expect(draft.steps.map((step) => step.order)).toEqual([1, 2]);
  });

  it("drops a servings range and splits a step paragraph", () => {
    const draft = draftFromModel(
      {
        title: "מרק",
        servings: "4-6",
        prepTimeMinutes: null,
        cookTimeMinutes: null,
        notes: null,
        tags: [],
        ingredients: [{ quantity: "1½", unit: "tsp", name: "כמון", note: null }],
        steps: "לחתוך.\n\nלבשל.",
      },
      job.sourceType,
      job.imageRefs,
    );
    expect(draft.servings).toBeNull();
    expect(draft.ingredients[0]).toMatchObject({ quantity: 1.5, unit: "כפית", name: "כמון" });
    expect(draft.steps.map((step) => step.text)).toEqual(["לחתוך.", "לבשל."]);
  });

  it("does not produce a done job when the model output is unusable", () => {
    expect(() => draftFromModel({ title: "" }, job.sourceType, job.imageRefs)).toThrow();
    const failed = failJob(job, "schema");
    expect(failed.status).toBe("failed");
    expect(failed.result).toBeNull();
    expect(failed.error).toBe("schema");
  });
});
