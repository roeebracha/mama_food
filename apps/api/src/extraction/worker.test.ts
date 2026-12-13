import { describe, expect, it } from "vitest";

import { createApp } from "../app";
import { createMemoryStore } from "../memory-store";
import type { Caller } from "../store";
import { RecipeImageReadError } from "./image-read";
import {
  EXTRACTION_FAILED_MESSAGE,
  IMAGE_NOT_FOUND_MESSAGE,
  IMAGE_READ_FAILED_MESSAGE,
} from "./messages";
import { runExtractionJob, runScheduledExtraction } from "./worker";

const caller: Caller = { userId: "user-a", jwt: "token-a" };

describe("extraction worker", () => {
  it("tells the model call which job it is for", async () => {
    const store = createMemoryStore();
    const started = await store.startJob(caller, {
      sourceType: "photo",
      imageId: "img",
      path: "users/user-a/note.jpg",
    });
    let seenJobId = "";
    await runExtractionJob({
      store,
      caller,
      job: started,
      source: { kind: "image" as const, bytes: new Uint8Array([1]) },
      modelId: "test-model",
      callModel: async (call) => {
        seenJobId = call.jobId;
        return { title: "" };
      },
      log: () => {},
    });
    expect(seenJobId).toBe(started.id);
  });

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
      source: { kind: "image" as const, bytes: new Uint8Array([1]) },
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
      source: { kind: "image" as const, bytes: new Uint8Array([1]) },
      modelId: "test-model",
      callModel: async () => ({ title: "" }),
      log: () => undefined,
    });
    expect(failed.status).toBe("failed");
    expect(failed.result).toBeNull();
    expect(failed.error).toBe(EXTRACTION_FAILED_MESSAGE);
    expect(failed.error).not.toContain("title");
    expect((await store.getJob(caller, started.id))?.status).toBe("failed");
  });

  it("stores a generic Hebrew error and logs the raw gateway message", async () => {
    const store = createMemoryStore();
    const started = await store.startJob(caller, {
      sourceType: "photo",
      imageId: "img",
      path: "users/user-a/note.jpg",
    });
    const logged: unknown[] = [];
    const failed = await runExtractionJob({
      store,
      caller,
      job: started,
      source: { kind: "image" as const, bytes: new Uint8Array([1]) },
      modelId: "test-model",
      callModel: async () => {
        throw new Error("gateway 500 sk-live-secret and the prompt");
      },
      log: (_message, error) => {
        logged.push(error);
      },
    });
    expect(failed.error).toBe(EXTRACTION_FAILED_MESSAGE);
    expect(JSON.stringify(failed)).not.toContain("sk-live-secret");
    expect(logged[0]).toBeInstanceOf(Error);
    expect((logged[0] as Error).message).toContain("sk-live-secret");
  });

  it("does not show the model id name when EXTRACTION_MODEL is unset", async () => {
    const store = createMemoryStore();
    const started = await store.startJob(caller, {
      sourceType: "photo",
      imageId: "img",
      path: "users/user-a/note.jpg",
    });
    const logged: { message: string; detail: unknown }[] = [];
    const failed = await runExtractionJob({
      store,
      caller,
      job: started,
      source: { kind: "image" as const, bytes: new Uint8Array([1]) },
      modelId: undefined,
      callModel: async () => {
        throw new Error("should not be called");
      },
      log: (message, detail) => {
        logged.push({ message, detail });
      },
    });
    expect(failed.error).toBe(EXTRACTION_FAILED_MESSAGE);
    expect(failed.error).not.toContain("EXTRACTION_MODEL");
    expect(logged).toHaveLength(1);
    expect(logged[0]?.message).toBe("extraction failed: EXTRACTION_MODEL is not set");
    expect(logged[0]?.detail).toMatchObject({
      jobId: started.id,
      reason: "model-not-configured",
      missingEnv: ["EXTRACTION_MODEL"],
    });
  });

  it("logs a reason code after the raw error when the gateway rejects the key", async () => {
    const store = createMemoryStore();
    const started = await store.startJob(caller, {
      sourceType: "photo",
      imageId: "img",
      path: "users/user-a/note.jpg",
    });
    const logged: { message: string; detail: unknown }[] = [];
    const rejected = Object.assign(new Error("Unauthenticated sk-live-secret"), {
      name: "GatewayAuthenticationError",
      statusCode: 401,
    });
    const failed = await runExtractionJob({
      store,
      caller,
      job: started,
      source: { kind: "image" as const, bytes: new Uint8Array([1]) },
      modelId: "test-model",
      callModel: async () => {
        throw rejected;
      },
      log: (message, detail) => {
        logged.push({ message, detail });
      },
    });
    expect(failed.status).toBe("failed");
    expect(failed.error).toBe(EXTRACTION_FAILED_MESSAGE);
    expect(logged[0]?.detail).toBe(rejected);
    expect(logged[1]?.message).toContain("AI Gateway rejected the credentials");
    expect(logged[1]?.detail).toMatchObject({
      jobId: started.id,
      reason: "gateway-auth",
      errorName: "GatewayAuthenticationError",
      statusCode: 401,
    });
    expect(JSON.stringify(logged[1])).not.toContain("sk-live-secret");
    expect(JSON.stringify(failed)).not.toContain("GatewayAuthenticationError");
  });

  it("logs a timeout reason code for a link job too", async () => {
    const store = createMemoryStore();
    const started = await store.startJob(caller, { sourceType: "link", sourceUrl: "https://example.com/r" });
    const logged: { message: string; detail: unknown }[] = [];
    const timeout = Object.assign(new Error("aborted"), { name: "TimeoutError" });
    const failed = await runExtractionJob({
      store,
      caller,
      job: started,
      source: { kind: "page" as const, text: "x".repeat(300), url: "https://example.com/r" },
      modelId: "test-model",
      callModel: async () => {
        throw timeout;
      },
      log: (message, detail) => {
        logged.push({ message, detail });
      },
    });
    expect(failed.status).toBe("failed");
    expect(logged.at(-1)?.detail).toMatchObject({ jobId: started.id, reason: "model-timeout" });
  });

  it("fails with the generic Hebrew message and logs a model timeout", async () => {
    const store = createMemoryStore();
    const started = await store.startJob(caller, {
      sourceType: "photo",
      imageId: "img",
      path: "users/user-a/note.jpg",
    });
    const logged: { message: string; error: unknown }[] = [];
    const timeout = new Error("The operation was aborted due to timeout");
    timeout.name = "TimeoutError";
    const failed = await runExtractionJob({
      store,
      caller,
      job: started,
      source: { kind: "image" as const, bytes: new Uint8Array([1]) },
      modelId: "test-model",
      callModel: async () => {
        throw timeout;
      },
      log: (message, error) => {
        logged.push({ message, error });
      },
    });
    expect(failed.status).toBe("failed");
    expect(failed.error).toBe(EXTRACTION_FAILED_MESSAGE);
    expect(JSON.stringify(failed)).not.toContain("aborted");
    expect(logged[0]?.message).toBe("extraction model call timed out");
    expect(logged[0]?.error).toBe(timeout);
    expect((await store.getJob(caller, started.id))?.error).toBe(EXTRACTION_FAILED_MESSAGE);
  });
});

describe("scheduled extraction", () => {
  it("claims processing before the download, then fails when the object is missing", async () => {
    const store = createMemoryStore();
    const started = await store.startJob(caller, {
      sourceType: "photo",
      imageId: "img",
      path: "users/user-a/note.jpg",
    });
    const logged: string[] = [];
    let statusDuringRead = "";
    const failed = await runScheduledExtraction({
      store,
      caller,
      job: started,
      readImage: async () => {
        statusDuringRead = (await store.getJob(caller, started.id))?.status ?? "";
        return null;
      },
      modelId: "test-model",
      callModel: async () => {
        throw new Error("should not be called");
      },
      log: (message) => {
        logged.push(message);
      },
    });
    expect(statusDuringRead).toBe("processing");
    expect(failed.error).toBe(IMAGE_NOT_FOUND_MESSAGE);
    expect(logged).toEqual(["extraction image missing"]);
    expect(JSON.stringify(failed)).not.toContain("NoSuchKey");
  });

  it("fails with a read message when the download is transient, and keeps the raw error in the log", async () => {
    const store = createMemoryStore();
    const started = await store.startJob(caller, {
      sourceType: "photo",
      imageId: "img",
      path: "users/user-a/note.jpg",
    });
    const logged: unknown[] = [];
    const cause = new RecipeImageReadError(new Error("connect ETIMEDOUT 10.0.0.5"), true);
    const failed = await runScheduledExtraction({
      store,
      caller,
      job: started,
      readImage: async () => {
        throw cause;
      },
      modelId: "test-model",
      callModel: async () => ({ title: "לא" }),
      log: (_message, error) => {
        logged.push(error);
      },
    });
    expect(failed.error).toBe(IMAGE_READ_FAILED_MESSAGE);
    expect(JSON.stringify(failed)).not.toContain("ETIMEDOUT");
    expect(logged[0]).toBe(cause);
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
