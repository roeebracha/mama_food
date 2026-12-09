import { describe, expect, it, vi } from "vitest";

import { createGatewayModelCall, type ModelCallRecord } from "./gateway";

const input = {
  jobId: "job-1",
  modelId: "google/gemini-3.5-flash",
  source: { kind: "image" as const, bytes: new Uint8Array([1, 2, 3]) },
  sourceType: "handwritten" as const,
  abortSignal: new AbortController().signal,
};

function clock(...times: number[]) {
  return () => times.shift() ?? 0;
}

describe("gateway model call log", () => {
  it("logs the model, duration, and tokens of a call and returns its output", async () => {
    const records: ModelCallRecord[] = [];
    const call = createGatewayModelCall({
      extract: async () => ({ output: { title: "מרק" }, inputTokens: 1800, outputTokens: 2500 }),
      log: (_message, record) => records.push(record),
      now: clock(1000, 13500),
    });
    await expect(call(input)).resolves.toEqual({ title: "מרק" });
    expect(records).toEqual([
      {
        jobId: "job-1",
        modelId: "google/gemini-3.5-flash",
        sourceType: "handwritten",
        ok: true,
        ms: 12500,
        inputTokens: 1800,
        outputTokens: 2500,
      },
    ]);
  });

  it("logs a failed call and rethrows it for the worker", async () => {
    const log = vi.fn();
    const failure = new Error("gateway down");
    const call = createGatewayModelCall({
      extract: async () => {
        throw failure;
      },
      log,
      now: clock(0, 400),
    });
    await expect(call(input)).rejects.toBe(failure);
    expect(log).toHaveBeenCalledWith(
      "extraction model call",
      expect.objectContaining({ jobId: "job-1", ok: false, ms: 400, inputTokens: null }),
    );
  });

  it("never puts the image bytes in the record", async () => {
    const log = vi.fn();
    const call = createGatewayModelCall({
      extract: async () => ({ output: {} }),
      log,
      now: clock(0, 1),
    });
    await call(input);
    expect(Object.keys(log.mock.calls[0]?.[1] ?? {})).not.toContain("bytes");
  });
});
