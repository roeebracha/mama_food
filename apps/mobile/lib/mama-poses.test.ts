import { describe, expect, it } from "vitest";

import { readFileSync } from "node:fs";

import { mamaLoops, mamaPlaysOnce, mamaPoses, mamaPoster, POSE_FALLBACK, resolvePose } from "./mama-poses";
import { MAMA_LOOKS } from "./mama-state-machine";

describe("mama poses", () => {
  it("loops every pose except the reactions, unless a screen overrides it", () => {
    for (const pose of mamaPoses) {
      expect(mamaLoops(pose)).toBe(!mamaPlaysOnce(pose));
      expect(mamaLoops(pose, false)).toBe(false);
      expect(mamaLoops(pose, true)).toBe(true);
    }
    expect(mamaPoses.filter(mamaPlaysOnce)).toEqual(["wave", "snap", "oops", "chefs-kiss", "thumbs", "celebrate"]);
  });

  it("has an animation source for every pose the state table uses", () => {
    // components/mama.tsx imports Lottie JSON, which vitest's node environment cannot load, so
    // read the file: each pose needs an import of its asset and a key in SOURCES.
    const mama = readFileSync(new URL("../components/mama.tsx", import.meta.url), "utf8");
    const sources = mama.slice(mama.indexOf("const SOURCES"), mama.indexOf("export type MamaProps"));
    for (const pose of new Set(Object.values(MAMA_LOOKS).map((look) => look.pose))) {
      expect(mama, pose).toContain(`@/assets/mama/mama-${pose}.json`);
      expect(sources, pose).toMatch(new RegExp(`(^|\\s)"?${pose}"?: `));
    }
  });

  it("falls back to a pose that always ships", () => {
    const alwaysThere = new Set(["idle", "stir", "read", "confused", "sleep", "search", "chefs-kiss", "thumbs", "celebrate"] as const);
    for (const [pose, fallback] of Object.entries(POSE_FALLBACK)) {
      expect(alwaysThere.has(fallback as never), pose).toBe(true);
    }
    expect(POSE_FALLBACK).toEqual({
      oops: "confused",
      taste: "read",
      snap: "read",
      wave: "idle",
      point: "sleep",
      love: "thumbs",
      timer: "idle",
    });
  });

  it("resolves a pose to itself, then to its fallback, then to idle", () => {
    expect(resolvePose("oops", () => true)).toBe("oops");
    expect(resolvePose("oops", (pose) => pose !== "oops")).toBe("confused");
    expect(resolvePose("love", (pose) => pose !== "love")).toBe("thumbs");
    // The fallback is missing too, and a pose with no fallback at all.
    expect(resolvePose("point", (pose) => pose !== "point" && pose !== "sleep")).toBe("idle");
    expect(resolvePose("stir", (pose) => pose !== "stir")).toBe("idle");
  });

  it("has a still frame for every pose", () => {
    for (const pose of mamaPoses) {
      expect(mamaPoster(pose)).toBeGreaterThanOrEqual(0);
      expect(mamaPoster(pose)).toBeLessThanOrEqual(1);
    }
  });
});
