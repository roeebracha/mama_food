import { DarkTheme, DefaultTheme, type Theme } from "expo-router";

import { colors, semanticAliases, type ColorScheme } from "./design-tokens";

type SemanticName = keyof typeof semanticAliases;

function semantic(scheme: ColorScheme): Record<SemanticName, string> {
  const entries = Object.entries(semanticAliases).map(([alias, token]) => [alias, colors[scheme][token]]);
  return Object.fromEntries(entries) as Record<SemanticName, string>;
}

/** The reusables names as hex, for places that cannot read CSS variables (React Navigation, icon `color`). */
export const THEME = {
  light: semantic("light"),
  dark: semantic("dark"),
} as const;

export const NAV_THEME: Record<ColorScheme, Theme> = {
  light: {
    ...DefaultTheme,
    colors: {
      background: THEME.light.background,
      border: THEME.light.border,
      card: THEME.light.card,
      notification: THEME.light.destructive,
      primary: THEME.light.primary,
      text: THEME.light.foreground,
    },
  },
  dark: {
    ...DarkTheme,
    colors: {
      background: THEME.dark.background,
      border: THEME.dark.border,
      card: THEME.dark.card,
      notification: THEME.dark.destructive,
      primary: THEME.dark.primary,
      text: THEME.dark.foreground,
    },
  },
};
