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

  it("does not produce a done job when the model output is unusable", () => {
    expect(() => draftFromModel({ title: "" }, job.sourceType, job.imageRefs)).toThrow();
    const failed = failJob(job, "schema");
    expect(failed.status).toBe("failed");
    expect(failed.result).toBeNull();
    expect(failed.error).toBe("schema");
  });
});
