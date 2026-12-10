import type { ImageRef } from "@mama/shared";
import { afterEach, describe, expect, it, vi } from "vitest";

import { mockExtractedDraft } from "./mock-draft";
import { MockExtractionService } from "./mock-extraction-service";

const image: ImageRef = { id: "img-1", path: "users/demo/imports/img-1.jpg" };
const now = "2024-06-01T06:40:00.000Z";

describe("MockExtractionService", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("moves queued to processing to done, and the done job carries a draft", async () => {
    vi.useFakeTimers();
    const service = new MockExtractionService({
      processingMs: 100,
      doneMs: 200,
      now: () => now,
      draftFor: (input) => mockExtractedDraft(input, "cat-grandma"),
    });

    const started = await service.start({ sourceType: "handwritten", imageRefs: [image] });
    expect(started.status).toBe("queued");
    expect(started.result).toBeNull();

    await vi.advanceTimersByTimeAsync(100);
    expect((await service.get(started.id))?.status).toBe("processing");

    await vi.advanceTimersByTimeAsync(100);
    const done = await service.get(started.id);
    expect(done?.status).toBe("done");
    expect(done?.result?.title).toBe("שקשוקה מהפתק");
    expect(done?.result?.originalImages[0]?.path).toBe(image.path);
    expect(done?.error).toBeNull();
  });

  it("starts a link job with the page and no image, and its draft keeps the page", async () => {
    vi.useFakeTimers();
    const service = new MockExtractionService({
      processingMs: 100,
      doneMs: 200,
      now: () => now,
      draftFor: (input) => mockExtractedDraft(input, null),
    });

    const started = await service.start({ sourceType: "link", sourceUrl: "https://example.com/shakshuka" });
    expect(started.imageRefs).toEqual([]);
    expect(started.sourceUrl).toBe("https://example.com/shakshuka");

    await vi.advanceTimersByTimeAsync(200);
    const done = await service.get(started.id);
    expect(done?.status).toBe("done");
    expect(done?.result?.sourceType).toBe("link");
    expect(done?.result?.sourceUrl).toBe("https://example.com/shakshuka");
    expect(done?.result?.originalImages).toEqual([]);
  });

  it("gives every job its own id", async () => {
    vi.useFakeTimers();
    const service = new MockExtractionService({ now: () => now, draftFor: (input) => mockExtractedDraft(input, null) });
    const first = await service.start({ sourceType: "link", sourceUrl: "https://example.com/a" });
    const second = await service.start({ sourceType: "link", sourceUrl: "https://example.com/b" });
    expect(first.id).not.toBe(second.id);
  });
});
