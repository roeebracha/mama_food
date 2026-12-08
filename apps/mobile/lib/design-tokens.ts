/**
 * Design system v2 colors (ADR-023), copied from the מאמא design system artifact.
 * The design system calls the coral `accent`; here it is `brand`, because `accent` is
 * react-native-reusables' pressed/hover tint. `global.css` mirrors these as HSL channels
 * and `design-tokens.test.ts` fails if the two drift.
 */
export const colors = {
  light: {
    "canvas": "#f7f5f2",
    "surface": "#ffffff",
    "surface-muted": "#efece8",
    "ink": "#1c1a1e",
    "ink-muted": "#5f5a63",
    "ink-faint": "#a09ba4",
    "on-ink": "#ffffff",
    "line": "#e7e3de",
    "line-strong": "#8a858e",
    "brand": "#e4573f",
    "brand-ink": "#b23722",
    "brand-soft": "#fce6e0",
    "success": "#21704a",
    "success-soft": "#e2f3e9",
    "danger": "#b02f29",
    "danger-soft": "#fbe7e5",
    "focus": "#2f6bd8",
    "wash-peach": "#fadcc9",
    "wash-rose": "#f5d5df",
    "wash-butter": "#fbebc4",
    "scrim": "rgba(28, 26, 30, 0.4)",
    "cat-grandma": "#ef7a8a",
    "cat-grandma-soft": "#fce7ea",
    "cat-grandma-ink": "#9e2f43",
    "cat-shabbat": "#f2b23e",
    "cat-shabbat-soft": "#fdf1d9",
    "cat-shabbat-ink": "#7f5300",
    "cat-weekday": "#6aa6ea",
    "cat-weekday-soft": "#e4effc",
    "cat-weekday-ink": "#1f5797",
    "cat-baking": "#f39a5f",
    "cat-baking-soft": "#fdeadd",
    "cat-baking-ink": "#984512",
    "cat-salads": "#48bfa0",
    "cat-salads-soft": "#ddf4ed",
    "cat-salads-ink": "#196450",
    "cat-soups": "#9e86e8",
    "cat-soups-soft": "#eee9fc",
    "cat-soups-ink": "#5640a3",
  },
  dark: {
    "canvas": "#141316",
    "surface": "#1e1c20",
    "surface-muted": "#29272c",
    "ink": "#f4f1ee",
    "ink-muted": "#ada8b1",
    "ink-faint": "#6d6872",
    "on-ink": "#141316",
    "line": "#322f36",
    "line-strong": "#7b7580",
    "brand": "#f2775f",
    "brand-ink": "#f79a86",
    "brand-soft": "#3b231e",
    "success": "#6bc995",
    "success-soft": "#1c3327",
    "danger": "#f2847b",
    "danger-soft": "#3a1f1d",
    "focus": "#8ab4ff",
    "wash-peach": "#3a2820",
    "wash-rose": "#3a232c",
    "wash-butter": "#3a3120",
    "scrim": "rgba(0, 0, 0, 0.6)",
    "cat-grandma": "#e86f80",
    "cat-grandma-soft": "#3a2328",
    "cat-grandma-ink": "#f7b3be",
    "cat-shabbat": "#e8a73a",
    "cat-shabbat-soft": "#3a3020",
    "cat-shabbat-ink": "#f5cf85",
    "cat-weekday": "#5e9be0",
    "cat-weekday-soft": "#1f2d40",
    "cat-weekday-ink": "#a9cbf5",
    "cat-baking": "#ea8e54",
    "cat-baking-soft": "#3b2a1f",
    "cat-baking-ink": "#f6be96",
    "cat-salads": "#3fb394",
    "cat-salads-soft": "#1b332c",
    "cat-salads-ink": "#8fdcc4",
    "cat-soups": "#9179e0",
    "cat-soups-soft": "#2b2640",
    "cat-soups-ink": "#c9b9f7",
  },
} as const;

export type ColorScheme = keyof typeof colors;
export type ColorToken = keyof (typeof colors)["light"];

/** The six category color sets. A category's color is derived from its id until categories store one. */
export const categoryColors = ["grandma", "shabbat", "weekday", "baking", "salads", "soups"] as const;
export type CategoryColor = (typeof categoryColors)[number];

export function categoryColor(id: string): CategoryColor {
  let total = 0;
  for (const char of id) {
    total = (total + (char.codePointAt(0) ?? 0)) % 9973;
  }
  return categoryColors[total % categoryColors.length] ?? "grandma";
}

/** Shadcn-style names that react-native-reusables reads, and the design-system token each one shows. */
export const semanticAliases = {
  "background": "canvas",
  "foreground": "ink",
  "card": "surface",
  "card-foreground": "ink",
  "popover": "surface",
  "popover-foreground": "ink",
  "primary": "ink",
  "primary-foreground": "on-ink",
  "secondary": "surface-muted",
  "secondary-foreground": "ink",
  "muted": "surface-muted",
  "muted-foreground": "ink-muted",
  "accent": "surface-muted",
  "accent-foreground": "ink",
  "destructive": "danger",
  "destructive-foreground": "on-ink",
  "border": "line",
  "input": "line-strong",
  "ring": "focus",
} as const satisfies Record<string, ColorToken>;

export const fonts = {
  sans: "IBMPlexSansHebrew_400Regular",
  sansMedium: "IBMPlexSansHebrew_500Medium",
  sansSemibold: "IBMPlexSansHebrew_600SemiBold",
  sansBold: "IBMPlexSansHebrew_700Bold",
  displaySemibold: "PlaypenSansHebrew_600SemiBold",
  displayBold: "PlaypenSansHebrew_700Bold",
  display: "PlaypenSansHebrew_800ExtraBold",
} as const;
