import { describe, expect, it } from "vitest";

import { createApp } from "../app";
import { createMemoryStore } from "../memory-store";
import type { Caller } from "../store";
import { STUCK_JOB_MESSAGE } from "./messages";
import { STUCK_PROCESSING_MS } from "./stuck";

const caller: Caller = { userId: "user-a", jwt: "token-a" };

describe("stuck processing jobs", () => {
  it("fails a processing job once it is 3 minutes old, and a late write cannot revive it", async () => {
    let current = new Date("2026-12-06T08:00:00.000Z");
    const store = createMemoryStore({ now: () => current });
    const started = await store.startJob(caller, {
      sourceType: "photo",
      imageId: "img",
      path: "users/user-a/note.jpg",
    });
    await store.saveJob(caller, { ...started, status: "processing" });

    current = new Date(current.getTime() + STUCK_PROCESSING_MS - 1);
    expect((await store.getJob(caller, started.id))?.status).toBe("processing");

    current = new Date("2026-12-06T08:00:00.000Z");
    current = new Date(current.getTime() + STUCK_PROCESSING_MS);
    const expired = await store.getJob(caller, started.id);
    expect(expired?.status).toBe("failed");
    expect(expired?.error).toBe(STUCK_JOB_MESSAGE);

    await store.saveJob(caller, {
      ...started,
      status: "done",
      result: null,
      error: null,
      updatedAt: new Date().toISOString(),
    });
    expect((await store.getJob(caller, started.id))?.status).toBe("failed");
  });

  it("leaves a queued job alone", async () => {
    let current = new Date("2026-12-06T08:00:00.000Z");
    const store = createMemoryStore({ now: () => current });
    const started = await store.startJob(caller, {
      sourceType: "photo",
      imageId: "img",
      path: "users/user-a/note.jpg",
    });
    current = new Date(current.getTime() + STUCK_PROCESSING_MS * 2);
    expect((await store.getJob(caller, started.id))?.status).toBe("queued");
  });
});

describe("stuck jobs on the status route", () => {
  it("returns the failed job from the poll", async () => {
    let current = new Date("2026-12-06T08:00:00.000Z");
    const store = createMemoryStore({ now: () => current });
    const app = createApp(store, async () => caller);
    const started = await store.startJob(caller, {
      sourceType: "photo",
      imageId: "img",
      path: "users/user-a/note.jpg",
    });
    await store.saveJob(caller, { ...started, status: "processing" });
    current = new Date(current.getTime() + STUCK_PROCESSING_MS);
    const response = await app.request(`/v1/extraction-jobs/${started.id}`, {
      headers: { authorization: "Bearer token-a" },
    });
    expect(response.status).toBe(200);
    const body = (await response.json()) as { job: { status: string; error: string } };
    expect(body.job.status).toBe("failed");
    expect(body.job.error).toBe(STUCK_JOB_MESSAGE);
  });
});
