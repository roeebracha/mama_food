import { describe, expect, it } from "vitest";

import { mamaLoops, mamaPlaysOnce, mamaPoses, mamaPoster } from "./mama-poses";

describe("mama poses", () => {
  it("loops every pose except the reactions, unless a screen overrides it", () => {
    for (const pose of mamaPoses) {
      expect(mamaLoops(pose)).toBe(!mamaPlaysOnce(pose));
      expect(mamaLoops(pose, false)).toBe(false);
      expect(mamaLoops(pose, true)).toBe(true);
    }
    expect(mamaPoses.filter(mamaPlaysOnce)).toEqual(["wave", "snap", "oops", "chefs-kiss", "thumbs", "celebrate"]);
  });

  it("has a still frame for every pose", () => {
    for (const pose of mamaPoses) {
      expect(mamaPoster(pose)).toBeGreaterThanOrEqual(0);
      expect(mamaPoster(pose)).toBeLessThanOrEqual(1);
    }
  });
});
