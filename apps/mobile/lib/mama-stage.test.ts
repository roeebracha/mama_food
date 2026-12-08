import { describe, expect, it } from "vitest";

import {
  activeScene,
  DEFAULT_SCENE,
  dockBottom,
  dockPortrait,
  MAMA_DOCK_GAP,
  MAMA_DOCK_SIZE,
  showDock,
  type MamaScene,
} from "./mama-stage";

const dock: MamaScene = { placement: "dock" };
const hidden: MamaScene = { placement: "hidden" };

describe("activeScene", () => {
  it("docks Mama when no screen has declared a scene", () => {
    expect(activeScene([])).toEqual(DEFAULT_SCENE);
  });

  it("follows the screen that gained focus last", () => {
    expect(
      activeScene([
        { id: "home", scene: dock },
        { id: "processing", scene: hidden },
      ]),
    ).toEqual(hidden);
  });
});

describe("showDock", () => {
  it("shows the dock to a signed-in cook on a docking screen", () => {
    expect(showDock({ scene: dock, signedIn: true, keyboardVisible: false })).toBe(true);
  });

  it("never shows a second Mama on a screen that has its own", () => {
    expect(showDock({ scene: hidden, signedIn: true, keyboardVisible: false })).toBe(false);
  });

  it("steps aside while the keyboard is up and before sign-in", () => {
    expect(showDock({ scene: dock, signedIn: true, keyboardVisible: true })).toBe(false);
    expect(showDock({ scene: dock, signedIn: false, keyboardVisible: false })).toBe(false);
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

describe("dockPortrait", () => {
  it("draws Mama larger than the dock and centred, so the circle crops to her face", () => {
    const art = dockPortrait(MAMA_DOCK_SIZE);
    expect(art.size).toBeGreaterThan(MAMA_DOCK_SIZE);
    expect(Math.abs(art.x * 2 + art.size - MAMA_DOCK_SIZE)).toBeLessThanOrEqual(1);
    expect(art.y).toBeLessThan(0);
  });
});
