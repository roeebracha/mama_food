import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import { extractionFailureKind, retryRequest } from "./failure";

// What the worker writes into a failed job (apps/api/src/extraction/messages.ts), read as text so the
// phone's table cannot drift from it: a new message fails this test until it is sorted.
const messages = readFileSync(new URL("../../../api/src/extraction/messages.ts", import.meta.url), "utf8");
const written = Object.fromEntries(
  [...messages.matchAll(/export const (\w+_MESSAGE) = "([^"]+)";/g)].map((match) => [match[1], match[2]]),
) as Record<string, string>;

/** Failures of ours or the network: a second try can work. */
const SYSTEM = [
  "EXTRACTION_FAILED_MESSAGE",
  "IMAGE_READ_FAILED_MESSAGE",
  "STUCK_JOB_MESSAGE",
  "PAGE_READ_FAILED_MESSAGE",
  "PAGE_EXTRACTION_FAILED_MESSAGE",
];
/** The input was the problem: another photo or link is the way out. */
const INPUT = [
  "IMAGE_NOT_FOUND_MESSAGE",
  "PAGE_BLOCKED_MESSAGE",
  "PAGE_NOT_FOUND_MESSAGE",
  "PAGE_REFUSED_MESSAGE",
  "PAGE_NO_RECIPE_MESSAGE",
];
/** Not a job's error: the 429 body of the start request. */
const NOT_A_JOB_ERROR = ["RATE_LIMIT_MESSAGE"];

describe("extractionFailureKind", () => {
  it("sorts every message the worker can write", () => {
    expect(Object.keys(written).sort()).toEqual([...SYSTEM, ...INPUT, ...NOT_A_JOB_ERROR].sort());
  });

  it("calls our side and the network system failures, and the photo or page the input's", () => {
    for (const name of SYSTEM) {
      expect(extractionFailureKind(written[name] ?? null), name).toBe("system");
    }
    for (const name of INPUT) {
      expect(extractionFailureKind(written[name] ?? null), name).toBe("input");
    }
  });

  it("treats an unknown sentence or no error as the input's, as before", () => {
    expect(extractionFailureKind("משהו שלא הכרנו")).toBe("input");
    expect(extractionFailureKind(null)).toBe("input");
  });
});

describe("retryRequest", () => {
  const imageRef = { id: "img-1", path: "u1/a.jpg" } as never;

  it("starts the same photo job again from its stored image", () => {
    expect(retryRequest({ sourceType: "photo", imageRefs: [imageRef], sourceUrl: null })).toEqual({
      sourceType: "photo",
      imageRefs: [imageRef],
    });
  });

  it("starts the same page job again from its address", () => {
    expect(
      retryRequest({ sourceType: "link", imageRefs: [], sourceUrl: "https://example.com/pie" as never }),
    ).toEqual({ sourceType: "link", sourceUrl: "https://example.com/pie" });
  });

  it("has nothing to restart from when the job lacks its input", () => {
    expect(retryRequest({ sourceType: "photo", imageRefs: [], sourceUrl: null })).toBeNull();
    expect(retryRequest({ sourceType: "photo", imageRefs: [imageRef, imageRef], sourceUrl: null })).toBeNull();
    expect(retryRequest({ sourceType: "link", imageRefs: [], sourceUrl: null })).toBeNull();
  });
});
