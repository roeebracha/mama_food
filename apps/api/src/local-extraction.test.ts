import type { AddressInfo } from "node:net";

import { serve, type ServerType } from "@hono/node-server";
import { waitUntil } from "@vercel/functions";
import { afterEach, describe, expect, it } from "vitest";

import { createApp } from "./app";
import { runExtractionJob } from "./extraction/worker";
import { createMemoryStore } from "./memory-store";
import { retainBackgroundWork } from "./production";
import type { Caller } from "./store";

const caller: Caller = { userId: "user-a", jwt: "token-a" };

const draft = {
  title: "שקשוקה",
  servings: null,
  prepTimeMinutes: null,
  cookTimeMinutes: 20,
  notes: null,
  tags: [] as string[],
  ingredients: [{ quantity: null, unit: null, name: "ביצים", note: null }],
  steps: ["לטגן."],
};

describe("local extraction", () => {
  let server: ServerType | undefined;

  afterEach(async () => {
    const current = server;
    server = undefined;
    if (!current) {
      return;
    }
    await new Promise<void>((resolve) => current.close(() => resolve()));
  });

  it("still runs the worker when waitUntil throws", async () => {
    let ran = false;
    const task = (async () => {
      ran = true;
    })();
    retainBackgroundWork(task, () => {
      throw new Error("no-context");
    });
    await task;
    expect(ran).toBe(true);
  });

  it("completes a job on the local server when waitUntil has no Vercel context", async () => {
    const store = createMemoryStore();
    const app = createApp(store, async () => caller, {
      schedule(callerToRun, job) {
        const task = runExtractionJob({
          store,
          caller: callerToRun,
          job,
          source: { kind: "image" as const, bytes: new Uint8Array([1]) },
          modelId: "test-model",
          callModel: async () => {
            await new Promise((resolve) => setTimeout(resolve, 40));
            return draft;
          },
        });
        retainBackgroundWork(task, waitUntil);
      },
    });

    server = serve({ fetch: app.fetch, hostname: "127.0.0.1", port: 0 });
    await new Promise<void>((resolve) => {
      server?.once("listening", () => resolve());
    });
    const address = server.address();
    if (!address || typeof address === "string") {
      throw new Error("expected a tcp port");
    }
    const port = (address as AddressInfo).port;
    const started = await fetch(`http://127.0.0.1:${port}/v1/extraction-jobs`, {
      method: "POST",
      headers: { authorization: "Bearer token-a", "content-type": "application/json" },
      body: JSON.stringify({
        sourceType: "handwritten",
        imageRefs: [{ id: "img", path: "users/user-a/note.jpg" }],
      }),
    });
    expect(started.status).toBe(202);
    const body = (await started.json()) as { job: { id: string; status: string } };
    expect(body.job.status).toBe("queued");

    let status = "queued";
    for (let attempt = 0; attempt < 30; attempt += 1) {
      const fetched = await fetch(`http://127.0.0.1:${port}/v1/extraction-jobs/${body.job.id}`, {
        headers: { authorization: "Bearer token-a" },
      });
      const json = (await fetched.json()) as { job: { status: string; error: string | null } };
      status = json.job.status;
      if (status === "done" || status === "failed") {
        expect(json.job.error).toBeNull();
        break;
      }
      await new Promise((resolve) => setTimeout(resolve, 20));
    }
    expect(status).toBe("done");
  });
});
