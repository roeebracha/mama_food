/**
 * Pure design tables. `theme.ts` and `design.ts` re-export these.
 * The test imports this file so it does not load React Native.
 */

export const fontFamily = {
  regular: "Heebo_400Regular",
  medium: "Heebo_500Medium",
  semibold: "Heebo_600SemiBold",
  bold: "Heebo_700Bold",
} as const;

export const space = {
  screen: 20,
  section: 24,
  stack: 12,
  touch: 44,
} as const;

export type ColorSchemeName = "light" | "dark";

/**
 * Navigation and component colors. Keep these in lockstep with `global.css`.
 * `lib/theme.test.ts` fails if a token drifts.
 */
export const THEME = {
  light: {
    background: "hsl(36 48% 96%)",
    foreground: "hsl(20 32% 12%)",
    card: "hsl(40 60% 99%)",
    cardForeground: "hsl(20 32% 12%)",
    popover: "hsl(40 60% 99%)",
    popoverForeground: "hsl(20 32% 12%)",
    primary: "hsl(14 64% 36%)",
    primaryForeground: "hsl(36 60% 98%)",
    secondary: "hsl(34 36% 91%)",
    secondaryForeground: "hsl(20 26% 16%)",
    muted: "hsl(34 28% 92%)",
    mutedForeground: "hsl(20 12% 30%)",
    accent: "hsl(92 24% 88%)",
    accentForeground: "hsl(140 24% 16%)",
    destructive: "hsl(2 68% 38%)",
    border: "hsl(30 20% 84%)",
    input: "hsl(30 20% 84%)",
    ring: "hsl(14 64% 36%)",
    radius: "1.15rem",
  },
  dark: {
    background: "hsl(20 16% 8%)",
    foreground: "hsl(36 42% 96%)",
    card: "hsl(22 14% 12%)",
    cardForeground: "hsl(36 42% 96%)",
    popover: "hsl(22 14% 12%)",
    popoverForeground: "hsl(36 42% 96%)",
    primary: "hsl(16 72% 68%)",
    primaryForeground: "hsl(20 22% 10%)",
    secondary: "hsl(22 12% 18%)",
    secondaryForeground: "hsl(36 42% 96%)",
    muted: "hsl(22 12% 16%)",
    mutedForeground: "hsl(30 16% 76%)",
    accent: "hsl(140 14% 18%)",
    accentForeground: "hsl(36 42% 96%)",
    destructive: "hsl(2 62% 62%)",
    border: "hsl(24 10% 22%)",
    input: "hsl(24 10% 22%)",
    ring: "hsl(16 72% 68%)",
    radius: "1.15rem",
  },
} as const;

type Plate = { wash: string; ink: string };

/**
 * Decorative washes for a recipe that has no photo yet.
 * Ink is the single Hebrew letter on top. These are not text or button colors.
 */
export const plates: Record<ColorSchemeName, readonly Plate[]> = {
  light: [
    { wash: "#F4D7C8", ink: "#6B3224" },
    { wash: "#E4E6C2", ink: "#3A481F" },
    { wash: "#F6E3C0", ink: "#684616" },
    { wash: "#E8D4C4", ink: "#5A3826" },
    { wash: "#F0CFC6", ink: "#722E2E" },
  ],
  dark: [
    { wash: "#4A2E26", ink: "#F6E4D8" },
    { wash: "#33382A", ink: "#E7E9C8" },
    { wash: "#433624", ink: "#F6E3C0" },
    { wash: "#3A2C26", ink: "#F0DDD0" },
    { wash: "#4A2A2A", ink: "#F6D4D0" },
  ],
};

export function plateFor(id: string, scheme: ColorSchemeName): Plate {
  const palette = plates[scheme];
  const total = [...id].reduce((sum, char) => sum + char.charCodeAt(0), 0);
  const plate = palette[total % palette.length];
  return plate ?? { wash: "#F4D7C8", ink: "#6B3224" };
}
