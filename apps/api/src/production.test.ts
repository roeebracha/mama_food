import { describe, expect, it } from "vitest";

import { retainBackgroundWork } from "./production";

describe("retainBackgroundWork", () => {
  it("runs the worker when waitUntil returns without holding the promise", async () => {
    let ran = false;
    const task = Promise.resolve().then(() => {
      ran = true;
    });
    retainBackgroundWork(task, () => undefined);
    await task;
    expect(ran).toBe(true);
  });

  it("runs the worker when waitUntil throws outside a Vercel request", async () => {
    let ran = false;
    const task = Promise.resolve().then(() => {
      ran = true;
    });
    retainBackgroundWork(task, () => {
      throw new Error("no request context");
    });
    await task;
    expect(ran).toBe(true);
  });
});
