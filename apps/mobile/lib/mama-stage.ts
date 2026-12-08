/**
 * Where the one Mama on screen sits (ADR-025). Screens declare a scene; the stage
 * (components/mama-stage.tsx) reads the active one and draws her. Everything here is
 * plain data so it can be tested without React Native.
 */

/** What a screen wants from Mama while it is focused. */
export type MamaScene =
  /** Mama sits in the corner dock. `lift` raises her above a bottom bar the screen owns. */
  | { placement: "dock"; lift?: number }
  /** The screen shows its own Mama, a photo, or a focused task, so the dock steps aside. */
  | { placement: "hidden" };

export type MamaSceneEntry = { id: string; scene: MamaScene };

/** A screen that declares nothing gets the dock. */
export const DEFAULT_SCENE: MamaScene = { placement: "dock" };

/** Dock diameter in points: the smallest size Mama still reads at (design/README.md, Meet Mama). */
export const MAMA_DOCK_SIZE = 64;
/** Distance from the screen's end edge (the left, in RTL). */
export const MAMA_DOCK_EDGE = 16;
/** Space between the dock and whatever is under it. */
export const MAMA_DOCK_GAP = 12;
/** Bottom padding a scrolling screen adds so its last row can scroll out from under the dock. */
export const MAMA_DOCK_CLEARANCE = MAMA_DOCK_SIZE + MAMA_DOCK_GAP * 2;

/**
 * The scene of the screen that gained focus last. A screen registers on focus and
 * unregisters on blur, so normally there is one entry; during a transition the newer wins.
 */
export function activeScene(entries: readonly MamaSceneEntry[]): MamaScene {
  return entries.at(-1)?.scene ?? DEFAULT_SCENE;
}

export function showDock(options: { scene: MamaScene; signedIn: boolean; keyboardVisible: boolean }): boolean {
  return options.signedIn && !options.keyboardVisible && options.scene.placement === "dock";
}

/** The dock's distance from the bottom of the window. */
export function dockBottom(options: {
  scene: MamaScene;
  inTabs: boolean;
  tabBarHeight: number;
  safeBottom: number;
}): number {
  const lift = options.scene.placement === "dock" ? Math.max(options.scene.lift ?? 0, 0) : 0;
  const floor = options.inTabs ? options.tabBarHeight : options.safeBottom;
  return floor + MAMA_DOCK_GAP + lift;
}

/**
 * Mama's 512 canvas is her whole body. In the dock she is drawn larger and shifted up,
 * so the round frame shows her face and apron: a crop, never a redraw or a stretch.
 */
export function dockPortrait(size: number = MAMA_DOCK_SIZE): { size: number; x: number; y: number } {
  const art = Math.round(size * 1.7);
  return { size: art, x: Math.round((size - art) / 2), y: Math.round(-0.16 * size) };
}
