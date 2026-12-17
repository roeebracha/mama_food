import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import {
  activeScene,
  artTransform,
  boxOffset,
  bubbleLayout,
  DEFAULT_SCENE,
  dockBottom,
  dockRect,
  heroRect,
  MAMA_ART_SIZE,
  MAMA_BUBBLE_GAP,
  MAMA_BUBBLE_MAX_SHARE,
  MAMA_DOCK_EDGE,
  MAMA_DOCK_GAP,
  MAMA_DOCK_SIZE,
  MAMA_MIN_SIZE,
  stageMode,
  type MamaScene,
} from "./mama-stage";

const dock: MamaScene = { placement: "dock" };
const hidden: MamaScene = { placement: "hidden" };
const hero: MamaScene = { placement: "hero", state: "loading", x: 105, y: 300, size: 180 };

describe("activeScene", () => {
  it("docks Mama when no screen has declared a scene", () => {
    expect(activeScene([])).toEqual(DEFAULT_SCENE);
  });

  it("follows the screen that gained focus last", () => {
    expect(
      activeScene([
        { id: "home", scene: dock },
        { id: "preview", scene: hidden },
      ]),
    ).toEqual(hidden);
  });

  it("lets a hero slot outrank its own screen's scene, whichever registered first", () => {
    expect(
      activeScene([
        { id: "slot", scene: hero },
        { id: "recipes", scene: { placement: "dock", lift: 72 } },
      ]),
    ).toEqual(hero);
  });
});

describe("stageMode", () => {
  it("docks Mama for a signed-in cook on a docking screen", () => {
    expect(stageMode({ scene: dock, signedIn: true, keyboardVisible: false })).toBe("dock");
  });

  it("plays the hero when a slot asks for it, even with the keyboard up", () => {
    expect(stageMode({ scene: hero, signedIn: true, keyboardVisible: true })).toBe("hero");
  });

  it("steps aside on a hidden screen, while typing in the dock, and before sign-in", () => {
    expect(stageMode({ scene: hidden, signedIn: true, keyboardVisible: false })).toBe("off");
    expect(stageMode({ scene: dock, signedIn: true, keyboardVisible: true })).toBe("off");
    expect(stageMode({ scene: hero, signedIn: false, keyboardVisible: false })).toBe("off");
  });
});

describe("dockBottom", () => {
  it("sits above the tab bar on a tab", () => {
    expect(dockBottom({ scene: dock, inTabs: true, tabBarHeight: 96, safeBottom: 34 })).toBe(96 + MAMA_DOCK_GAP);
  });

  it("sits above the home indicator on a pushed screen", () => {
    expect(dockBottom({ scene: dock, inTabs: false, tabBarHeight: 96, safeBottom: 34 })).toBe(34 + MAMA_DOCK_GAP);
  });

  it("rises above a bar the screen owns, and ignores a negative lift", () => {
    expect(dockBottom({ scene: { placement: "dock", lift: 72 }, inTabs: true, tabBarHeight: 96, safeBottom: 34 })).toBe(
      96 + MAMA_DOCK_GAP + 72,
    );
    expect(dockBottom({ scene: { placement: "dock", lift: -5 }, inTabs: false, tabBarHeight: 0, safeBottom: 0 })).toBe(
      MAMA_DOCK_GAP,
    );
  });
});

describe("rects", () => {
  it("puts the dock at the left edge, its bottom `bottom` points above the stage's", () => {
    expect(dockRect({ height: 844 }, 108)).toEqual({ x: MAMA_DOCK_EDGE, y: 844 - 108 - MAMA_DOCK_SIZE, size: MAMA_DOCK_SIZE });
  });

  it("moves a slot's window rect into stage coordinates", () => {
    expect(heroRect({ x: 105, y: 300, size: 180 }, { x: 0, y: 20 })).toEqual({ x: 105, y: 280, size: 180 });
  });

  it("offsets the centred box so it lands on the rect", () => {
    expect(boxOffset({ x: 0, y: 0, size: 100 }, { width: 400, height: 800 })).toEqual({ x: -150, y: -350 });
    expect(boxOffset({ x: 150, y: 350, size: 100 }, { width: 400, height: 800 })).toEqual({ x: 0, y: 0 });
  });
});

describe("artTransform", () => {
  it("draws the hero whole, filling its box", () => {
    const art = artTransform(1, 180);
    expect(art.y).toBeCloseTo(0);
    expect(art.scale * MAMA_ART_SIZE).toBeCloseTo(180);
  });

  it("draws the dock larger than the circle and shifted, so the circle crops to her face", () => {
    const art = artTransform(0, MAMA_DOCK_SIZE);
    expect(art.scale * MAMA_ART_SIZE).toBeCloseTo(MAMA_DOCK_SIZE * 1.7);
    // The art's top sits 0.16 of the dock above the circle's top.
    expect(art.y - (art.scale * MAMA_ART_SIZE) / 2 + MAMA_DOCK_SIZE / 2).toBeCloseTo(-0.16 * MAMA_DOCK_SIZE);
  });
});

describe("the chat bubble", () => {
  it("keeps Mama in the dock when the keyboard opens for her bubble", () => {
    expect(stageMode({ scene: dock, signedIn: true, keyboardVisible: true, bubbleOpen: true })).toBe("dock");
    expect(stageMode({ scene: hidden, signedIn: true, keyboardVisible: true, bubbleOpen: true })).toBe("off");
  });

  it("puts the dock on top of the keyboard, ignoring the tab bar and lift", () => {
    const lifted: MamaScene = { placement: "dock", lift: 80 };
    expect(
      dockBottom({ scene: lifted, inTabs: true, tabBarHeight: 96, safeBottom: 34, keyboardHeight: 336 }),
    ).toBe(336 + MAMA_DOCK_GAP);
    expect(dockBottom({ scene: lifted, inTabs: true, tabBarHeight: 96, safeBottom: 34, keyboardHeight: 0 })).toBe(
      96 + MAMA_DOCK_GAP + 80,
    );
  });

  it("stands above the dock, across the screen, with its tail over Mama", () => {
    const frame = { width: 390, height: 844 };
    const docked = dockRect(frame, 108);
    const layout = bubbleLayout(frame, docked, 47);
    expect(layout.width).toBe(390 - MAMA_DOCK_EDGE * 2);
    expect(frame.height - layout.bottom).toBe(docked.y - MAMA_BUBBLE_GAP);
    expect(layout.maxHeight).toBe(844 * MAMA_BUBBLE_MAX_SHARE);
    // The dock is at the left edge in RTL, so the tail sits left of the centre.
    expect(layout.tailX).toBe(MAMA_DOCK_EDGE + MAMA_DOCK_SIZE / 2 - 390 / 2);
  });

  it("shrinks to the room left under the status bar when the keyboard is up", () => {
    const frame = { width: 390, height: 844 };
    const docked = dockRect(frame, 336 + MAMA_DOCK_GAP);
    const layout = bubbleLayout(frame, docked, 47);
    expect(layout.maxHeight).toBe(docked.y - MAMA_BUBBLE_GAP - 47 - MAMA_DOCK_EDGE);
  });
});

describe("the smallest Mama", () => {
  it("is 56pt, and the dock is not below it", () => {
    expect(MAMA_MIN_SIZE).toBe(56);
    expect(MAMA_DOCK_SIZE).toBeGreaterThanOrEqual(MAMA_MIN_SIZE);
  });

  it("is what the thinking Mama in the chat is drawn at", () => {
    const thread = readFileSync(new URL("../components/mama-chat-thread.tsx", import.meta.url), "utf8");
    const sizes = [...thread.matchAll(/<Mama\b[^>]*\bsize=\{([^}]+)\}/g)].map((match) => match[1]);
    expect(sizes).toEqual(["MAMA_MIN_SIZE"]);
  });
});
