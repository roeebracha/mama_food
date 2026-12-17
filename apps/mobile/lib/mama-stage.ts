import type { MamaState } from "./mama-state-machine";

/**
 * Where the one Mama on screen sits (ADR-025). Screens declare a scene; the stage
 * (components/mama-stage.tsx) reads the active one and draws her. Everything here is
 * plain data so it can be tested without React Native. The geometry helpers are also
 * worklets, so the stage's animated styles can call them on the UI thread.
 */

/** A square in the stage's own coordinates, from its top-left corner. */
export type MamaRect = { x: number; y: number; size: number };

/** What a screen wants from Mama while it is focused. */
export type MamaScene =
  /** Mama sits in the corner dock. `lift` raises her above a bottom bar the screen owns. */
  | { placement: "dock"; lift?: number }
  /**
   * Mama is the protagonist of the screen, large, at a `MamaSlot`'s place (window
   * coordinates). With `delayMs`, she moves there only if the state lasts that long.
   */
  | { placement: "hero"; state: MamaState; x: number; y: number; size: number; delayMs?: number }
  /** A photo or a focused task, so Mama steps aside. */
  | { placement: "hidden" };

export type MamaSceneEntry = { id: string; scene: MamaScene };

/** A screen that declares nothing gets the dock. */
export const DEFAULT_SCENE: MamaScene = { placement: "dock" };

/** Dock diameter in points: the smallest size Mama still reads at (design/README.md, Meet Mama). */
export const MAMA_DOCK_SIZE = 64;
/** Below this Mama stops reading and the app icon stands in (design/README.md, Size): the toast and dock minimum. */
export const MAMA_MIN_SIZE = 56;
/** Distance from the screen's end edge (the left, in RTL). */
export const MAMA_DOCK_EDGE = 16;
/** Space between the dock and whatever is under it. */
export const MAMA_DOCK_GAP = 12;
/** Bottom padding a scrolling screen adds so its last row can scroll out from under the dock. */
export const MAMA_DOCK_CLEARANCE = MAMA_DOCK_SIZE + MAMA_DOCK_GAP * 2;
/** The Lottie is drawn once at this size and scaled: the largest hero in the design system. */
export const MAMA_ART_SIZE = 220;
/** Flight between dock and hero. Mama is the motion (design/README.md), so it may exceed UI timing. */
export const MAMA_FLIGHT_MS = 380;

/**
 * The scene the stage plays. A hero slot outranks the screen's own scene, because the
 * slot is rendered for a state (loading, empty) inside a screen that otherwise docks
 * her. Otherwise the screen that gained focus last wins.
 */
export function activeScene(entries: readonly MamaSceneEntry[]): MamaScene {
  const hero = [...entries].reverse().find((entry) => entry.scene.placement === "hero");
  return (hero ?? entries.at(-1))?.scene ?? DEFAULT_SCENE;
}

export type StageMode = "dock" | "hero" | "off";

export function stageMode(options: {
  scene: MamaScene;
  signedIn: boolean;
  keyboardVisible: boolean;
  /** The chat bubble is open, so the keyboard is hers and she stays. */
  bubbleOpen?: boolean;
}): StageMode {
  const { scene, signedIn, keyboardVisible, bubbleOpen = false } = options;
  if (!signedIn || scene.placement === "hidden") {
    return "off";
  }
  if (scene.placement === "hero") {
    return "hero";
  }
  return keyboardVisible && !bubbleOpen ? "off" : "dock";
}

/**
 * The dock's distance from the bottom of the window. While the chat bubble is open and
 * the keyboard is up, the dock rides on top of the keyboard and the bubble on top of her.
 */
export function dockBottom(options: {
  scene: MamaScene;
  inTabs: boolean;
  tabBarHeight: number;
  safeBottom: number;
  keyboardHeight?: number;
}): number {
  const keyboard = Math.max(options.keyboardHeight ?? 0, 0);
  if (keyboard > 0) {
    return keyboard + MAMA_DOCK_GAP;
  }
  const lift = options.scene.placement === "dock" ? Math.max(options.scene.lift ?? 0, 0) : 0;
  const floor = options.inTabs ? options.tabBarHeight : options.safeBottom;
  return floor + MAMA_DOCK_GAP + lift;
}

/** The dock as a square, at the end edge. The app is always RTL (ADR-001), so that is the left. */
export function dockRect(frame: { height: number }, bottom: number): MamaRect {
  return { x: MAMA_DOCK_EDGE, y: frame.height - bottom - MAMA_DOCK_SIZE, size: MAMA_DOCK_SIZE };
}

/** A slot's window rect, moved into the stage's coordinates. */
export function heroRect(scene: { x: number; y: number; size: number }, origin: { x: number; y: number }): MamaRect {
  return { x: scene.x - origin.x, y: scene.y - origin.y, size: scene.size };
}

/**
 * The stage centres Mama's box and moves it with a transform, because transforms are
 * physical while `left` is swapped in RTL on native and not on web.
 */
export function boxOffset(rect: MamaRect, frame: { width: number; height: number }): { x: number; y: number } {
  "worklet";
  return { x: rect.x + rect.size / 2 - frame.width / 2, y: rect.y + rect.size / 2 - frame.height / 2 };
}

/**
 * Mama's art inside a box of `size`, at `hero` from 0 (dock) to 1 (hero). In the dock her
 * 512 canvas is drawn at 1.7x and shifted up, so the circle crops her to face and apron:
 * a crop, never a redraw. As a hero she is drawn whole. The art is centred in the box,
 * so this is an offset from the box's centre and a scale of the MAMA_ART_SIZE drawing.
 */
export function artTransform(hero: number, size: number): { y: number; scale: number } {
  "worklet";
  const factor = 1.7 - 0.7 * hero;
  const art = size * factor;
  const top = -0.16 * (1 - hero) * size;
  return { y: top + art / 2 - size / 2, scale: art / MAMA_ART_SIZE };
}

/** Space between the dock and the chat bubble above her; the bubble's tail sits in it. */
export const MAMA_BUBBLE_GAP = 14;
/** The bubble is a quick question, not a screen: at most this share of the window. */
export const MAMA_BUBBLE_MAX_SHARE = 0.6;

export type BubbleLayout = {
  width: number;
  /** From the bottom of the stage to the bottom of the bubble. */
  bottom: number;
  maxHeight: number;
  /** The tail's offset from the bubble's centre, so it points at Mama. */
  tailX: number;
};

/**
 * The chat bubble stands above the dock, across the screen with the dock's edge margin
 * on both sides, and its tail points down at her. It never reaches under the status bar.
 */
export function bubbleLayout(frame: { width: number; height: number }, dock: MamaRect, safeTop: number): BubbleLayout {
  const bottom = frame.height - dock.y + MAMA_BUBBLE_GAP;
  const room = frame.height - bottom - safeTop - MAMA_DOCK_EDGE;
  return {
    width: frame.width - MAMA_DOCK_EDGE * 2,
    bottom,
    maxHeight: Math.max(Math.min(frame.height * MAMA_BUBBLE_MAX_SHARE, room), 0),
    tailX: dock.x + dock.size / 2 - frame.width / 2,
  };
}
