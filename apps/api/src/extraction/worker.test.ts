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
import { errorSummary, redactSecrets, runExtractionJob, runScheduledExtraction } from "./worker";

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
    expect(logged[0]).toEqual({ name: "Error", message: "gateway 500 [REDACTED] and the prompt" });
  });

  it("does not show the model id name when EXTRACTION_MODEL is unset", async () => {
    const store = createMemoryStore();
    const started = await store.startJob(caller, {
      sourceType: "photo",
      imageId: "img",
      path: "users/user-a/note.jpg",
    });
    const logged: string[] = [];
    const failed = await runExtractionJob({
      store,
      caller,
      job: started,
      source: { kind: "image" as const, bytes: new Uint8Array([1]) },
      modelId: undefined,
      callModel: async () => {
        throw new Error("should not be called");
      },
      log: (message) => {
        logged.push(message);
      },
    });
    expect(failed.error).toBe(EXTRACTION_FAILED_MESSAGE);
    expect(failed.error).not.toContain("EXTRACTION_MODEL");
    expect(logged).toEqual(["EXTRACTION_MODEL is unset"]);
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
    expect(logged[0]?.error).toEqual({ name: "TimeoutError", message: "The operation was aborted due to timeout" });
    expect((await store.getJob(caller, started.id))?.error).toBe(EXTRACTION_FAILED_MESSAGE);
  });
});

describe("model call failure logging", () => {
  it("logs only the error name and message, never the request body or response", async () => {
    const store = createMemoryStore();
    const started = await store.startJob(caller, {
      sourceType: "photo",
      imageId: "img",
      path: "users/user-a/note.jpg",
    });
    const logged: unknown[] = [];
    const providerError = Object.assign(new Error("gateway 400"), {
      name: "AI_APICallError",
      requestBodyValues: { prompt: "תוכן התמונה של המבשלת" },
      responseBody: "raw provider response",
    });
    await runExtractionJob({
      store,
      caller,
      job: started,
      source: { kind: "image" as const, bytes: new Uint8Array([1]) },
      modelId: "test-model",
      callModel: async () => {
        throw providerError;
      },
      log: (_message, error) => {
        logged.push(error);
      },
    });
    expect(logged).toEqual([{ name: "AI_APICallError", message: "gateway 400" }]);
    const written = JSON.stringify(logged);
    expect(written).not.toContain("תוכן התמונה");
    expect(written).not.toContain("raw provider response");
  });

  it("summarizes something thrown that is not an Error without copying it", () => {
    expect(errorSummary({ requestBodyValues: "secret" })).toEqual({
      name: "object",
      message: "(not an Error)",
    });
    expect(errorSummary("plain")).toEqual({ name: "string", message: "plain" });
    expect(errorSummary(new Error(".. ".repeat(300))).message).toHaveLength(500);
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

  it("fails with a read message when the download is transient, and logs only the error name and message", async () => {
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
    expect(logged[0]).toEqual({ name: "RecipeImageReadError", message: "recipe-image-read-failed" });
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

describe("redactSecrets", () => {
  const hex = "0123456789abcdef0123456789abcdef";
  const base64 = "QWxhZGRpbjpvcGVuIHNlc2FtZSEhQWxhZGRpbg";
  const base64url = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9_-";

  it.each([
    ["sk- key", "gateway said sk-abc123XYZ failed", "sk-abc123XYZ"],
    ["sk_live key", "key sk_live_51H8xYz failed", "sk_live_51H8xYz"],
    ["sk-proj key", "key sk-proj-AbCdEf123 failed", "sk-proj-AbCdEf123"],
    ["Bearer token", "sent Bearer abc.def-ghi_jkl and got 401", "abc.def-ghi_jkl"],
    ["bearer, lower case", "sent bearer tok123", "tok123"],
    ["Authorization header", "Authorization: Basic dXNlcjpwdw== refused", "dXNlcjpwdw"],
    ["authorization with Bearer", "authorization: Bearer shorttok refused", "shorttok"],
    ["postgres connection string", "connect postgres://mama:hunter2@db.example.com:5432/app failed", "hunter2"],
    ["postgresql connection string", "connect postgresql://mama:hunter2@db.example.com/app failed", "hunter2"],
    ["other scheme with credentials", "fetch https://user:p4ssw0rd@example.com/x failed", "p4ssw0rd"],
    ["long hex token", `token ${hex} rejected`, hex],
    ["long base64 token", `token ${base64}== rejected`, base64],
    ["long base64url token", `token ${base64url} rejected`, base64url],
  ])("redacts a %s", (_name, input, secret) => {
    const out = redactSecrets(input);
    expect(out).toContain("[REDACTED]");
    expect(out).not.toContain(secret);
  });

  it("leaves ordinary messages alone", () => {
    expect(redactSecrets("connect ETIMEDOUT 10.0.0.5")).toBe("connect ETIMEDOUT 10.0.0.5");
    expect(redactSecrets("The operation was aborted due to timeout")).toBe(
      "The operation was aborted due to timeout",
    );
  });

  it("redacts a secret that crosses the 500-character cut", () => {
    const out = redactSecrets("a ".repeat(240) + "sk-live-" + "z".repeat(80));
    expect(out).not.toContain("sk-live");
    expect(out.length).toBeLessThanOrEqual(500);
  });

  it("runs in linear time on hostile 4 MB messages", () => {
    const size = 4 * 1024 * 1024;
    for (const unit of ["authorization: ", "bearer ", "a://:", "sk-", "sk_", "0123456789abcdef ", "Aa1+/_-=", " \t"]) {
      const input = unit.repeat(Math.ceil(size / unit.length));
      const started = performance.now();
      redactSecrets(input);
      expect((performance.now() - started) / 1000).toBeLessThan(3);
    }
  });
});
