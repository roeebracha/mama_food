import { describe, expect, it } from "vitest";

import { createApp } from "../app";
import { createMemoryStore } from "../memory-store";
import type { Caller } from "../store";
import { runExtractionJob } from "./worker";

const caller: Caller = { userId: "user-a", jwt: "token-a" };

describe("extraction worker", () => {
  it("stores a done job only when the draft validates", async () => {
    const store = createMemoryStore();
    const started = await store.startJob(caller, {
      sourceType: "photo",
      imageId: "img",
      path: "users/user-a/note.jpg",
    });
    const done = await runExtractionJob({
      store,
      caller,
      job: started,
      bytes: new Uint8Array([1]),
      modelId: "test-model",
      callModel: async () => ({
        title: "מרק",
        servings: null,
        prepTimeMinutes: null,
        cookTimeMinutes: 20,
        notes: null,
        tags: [],
        ingredients: [{ quantity: null, unit: null, name: "מים", note: null }],
        steps: ["להרתיח."],
      }),
    });
    expect(done.status).toBe("done");
    expect((await store.getJob(caller, started.id))?.result?.title).toBe("מרק");
  });

  it("stores a failed job when the model returns something the schema rejects", async () => {
    const store = createMemoryStore();
    const started = await store.startJob(caller, {
      sourceType: "photo",
      imageId: "img",
      path: "users/user-a/note.jpg",
    });
    const failed = await runExtractionJob({
      store,
      caller,
      job: started,
      bytes: new Uint8Array([1]),
      modelId: "test-model",
      callModel: async () => ({ title: "" }),
    });
    expect(failed.status).toBe("failed");
    expect(failed.result).toBeNull();
    expect((await store.getJob(caller, started.id))?.status).toBe("failed");
  });
});

describe("extraction route schedules work without waiting", () => {
  it("returns the queued job before the worker finishes", async () => {
    const store = createMemoryStore();
    let scheduled = false;
    const app = createApp(store, async () => caller, {
      schedule(callerToRun, job) {
        scheduled = true;
        expect(callerToRun.userId).toBe("user-a");
        expect(job.status).toBe("queued");
      },
    });
    const response = await app.request("/v1/extraction-jobs", {
      method: "POST",
      headers: { authorization: "Bearer token-a", "content-type": "application/json" },
      body: JSON.stringify({
        sourceType: "handwritten",
        imageRefs: [{ id: "img", path: "users/user-a/note.jpg" }],
      }),
    });
    expect(response.status).toBe(202);
    expect(scheduled).toBe(true);
    const body = (await response.json()) as { job: { status: string } };
    expect(body.job.status).toBe("queued");
  });
});
