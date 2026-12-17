import { describe, expect, it } from "vitest";

import { readFileSync } from "node:fs";

import { mamaPlaysOnce, mamaPoses } from "./mama-poses";
import {
  chatState,
  EXTRACTION_LONG_AFTER_MS,
  extractionState,
  MAMA_LOOKS,
  mamaLook,
  msUntilLongWait,
  type MamaState,
} from "./mama-state-machine";

describe("the state table", () => {
  it("maps every app state to the pose design/README.md gives it", () => {
    const poses: Record<MamaState, string> = Object.fromEntries(
      Object.entries(MAMA_LOOKS).map(([state, look]) => [state, look.pose]),
    ) as Record<MamaState, string>;
    expect(poses).toEqual({
      idle: "idle",
      loading: "stir",
      "photo.sent": "snap",
      extracting: "read",
      "extracting.long": "taste",
      searching: "search",
      empty: "sleep",
      coach: "point",
      chatting: "read",
      input_error: "confused",
      system_error: "oops",
      welcome: "wave",
      "recipe.opened": "chefs-kiss",
      "recipe.saved": "thumbs",
      milestone: "celebrate",
      favorited: "love",
      timer: "timer",
    });
  });

  it("uses every pose the app ships", () => {
    const used = new Set(Object.values(MAMA_LOOKS).map((look) => look.pose));
    expect([...mamaPoses].filter((pose) => !used.has(pose))).toEqual([]);
  });

  it("gives every state a Hebrew line", () => {
    for (const look of Object.values(MAMA_LOOKS)) {
      expect(look.line).toMatch(/[֐-׿]/);
    }
  });

  it("plays the reactions once, so they end at rest in the dock", () => {
    for (const state of ["welcome", "recipe.opened", "recipe.saved", "milestone"] as const) {
      expect(mamaPlaysOnce(mamaLook(state).pose)).toBe(true);
    }
  });

  it("keeps errors apart: oops for our side, confused for the input", () => {
    expect(mamaLook("system_error").pose).toBe("oops");
    expect(mamaLook("input_error").pose).toBe("confused");
  });
});

describe("the pose boundary", () => {
  it("keeps poses inside components/mama.tsx: no other component picks or imports one", () => {
    const files = [
      "../components/mama-stage.tsx",
      "../components/mama-slot.tsx",
      "../components/mama-chat-thread.tsx",
      "../components/mama-bubble.tsx",
      "../components/mama-provider.tsx",
      "../app/(tabs)/mama-ai.tsx",
      "../app/(tabs)/index.tsx",
      "../app/(tabs)/recipes.tsx",
      "../app/add/processing.tsx",
    ];
    for (const file of files) {
      const source = readFileSync(new URL(file, import.meta.url), "utf8");
      expect(source, file).not.toMatch(/\bMamaPose\b|\.pose\b|\bpose=|\bpose:/);
    }
  });
});

describe("extractionState", () => {
  const photo = { fromPage: false, processingForMs: 0 };
  const page = { fromPage: true, processingForMs: 0 };

  it("snaps for a queued photo, and reads a queued page", () => {
    expect(extractionState({ ...photo, status: "queued" })).toBe("photo.sent");
    expect(extractionState({ ...page, status: "queued" })).toBe("extracting");
  });

  it("reads, then tastes once processing runs long", () => {
    expect(extractionState({ ...photo, status: "processing" })).toBe("extracting");
    expect(
      extractionState({ ...photo, status: "processing", processingForMs: EXTRACTION_LONG_AFTER_MS - 1 }),
    ).toBe("extracting");
    expect(
      extractionState({ ...photo, status: "processing", processingForMs: EXTRACTION_LONG_AFTER_MS }),
    ).toBe("extracting.long");
    expect(
      extractionState({ ...page, status: "processing", processingForMs: EXTRACTION_LONG_AFTER_MS }),
    ).toBe("extracting.long");
  });

  it("switches to taste after 4 seconds", () => {
    expect(EXTRACTION_LONG_AFTER_MS).toBe(4000);
  });

  it("tastes for the moment before review", () => {
    expect(extractionState({ ...photo, status: "done" })).toBe("extracting.long");
  });

  it("is confused when the input failed, and says oops when our side or the network did", () => {
    expect(extractionState({ ...photo, status: "failed" })).toBe("input_error");
    expect(extractionState({ ...photo, status: "failed", failureKind: "input" })).toBe("input_error");
    expect(extractionState({ ...photo, status: "failed", failureKind: "system" })).toBe("system_error");
    expect(extractionState({ ...page, status: "failed", failureKind: "system" })).toBe("system_error");
  });

  it("says oops while the connection is lost, but never over a finished job", () => {
    for (const status of ["queued", "processing"] as const) {
      expect(extractionState({ ...photo, status, connectionLost: true })).toBe("system_error");
      expect(extractionState({ ...page, status, connectionLost: true })).toBe("system_error");
    }
    expect(extractionState({ ...photo, status: "done", connectionLost: true })).toBe("extracting.long");
    expect(extractionState({ ...photo, status: "failed", failureKind: "input", connectionLost: true })).toBe("input_error");
  });

  it("does not promise that the end is near: the line stays true on a slow job", () => {
    const { line } = mamaLook("extracting.long");
    expect(line).not.toMatch(/עוד רגע|כמעט|מיד|שניות|דקה/);
    expect(line).toContain("עובדת");
  });
});

describe("msUntilLongWait", () => {
  it("waits for the screen to see the job processing, then counts down to the long wait", () => {
    expect(msUntilLongWait(null, 5000)).toBeNull();
    expect(msUntilLongWait(1000, 1000)).toBe(EXTRACTION_LONG_AFTER_MS);
    expect(msUntilLongWait(1000, 1000 + 1500)).toBe(EXTRACTION_LONG_AFTER_MS - 1500);
    expect(msUntilLongWait(1000, 1000 + EXTRACTION_LONG_AFTER_MS)).toBe(0);
    expect(msUntilLongWait(1000, 1000 + EXTRACTION_LONG_AFTER_MS + 700)).toBe(0);
  });

  it("agrees with extractionState about when the long wait begins", () => {
    const since = 2000;
    const job = { status: "processing", fromPage: false } as const;
    for (const at of [since, since + 3999, since + 4000, since + 9000]) {
      const long = msUntilLongWait(since, at) === 0;
      expect(extractionState({ ...job, processingForMs: at - since }) === "extracting.long", String(at)).toBe(long);
    }
  });
});

describe("chatState", () => {
  it("reads while answering, says oops after a failed answer, and rests otherwise", () => {
    expect(chatState({ thinking: true, lastFailed: false })).toBe("chatting");
    expect(chatState({ thinking: true, lastFailed: true })).toBe("chatting");
    expect(chatState({ thinking: false, lastFailed: true })).toBe("system_error");
    expect(chatState({ thinking: false, lastFailed: false })).toBe("idle");
  });
});
