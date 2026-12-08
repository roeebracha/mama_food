import { describe, expect, it } from "vitest";

import { mamaLoops, mamaPoses, mamaPoster } from "./mama-poses";

describe("mama poses", () => {
  it("loops the poses the app uses unless a screen overrides it", () => {
    for (const pose of mamaPoses) {
      expect(mamaLoops(pose)).toBe(true);
      expect(mamaLoops(pose, false)).toBe(false);
    }
  });

  it("has a still frame for every pose", () => {
    for (const pose of mamaPoses) {
      expect(mamaPoster(pose)).toBeGreaterThanOrEqual(0);
      expect(mamaPoster(pose)).toBeLessThanOrEqual(1);
    }
  });
});
