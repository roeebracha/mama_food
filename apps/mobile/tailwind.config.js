const { hairlineWidth } = require("nativewind/theme");

const token = (name) => `hsl(var(--${name}))`;
const categoryColors = ["grandma", "shabbat", "weekday", "baking", "salads", "soups"];

/** @type {import('tailwindcss').Config} */
module.exports = {
  darkMode: "class",
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}"],
  presets: [require("nativewind/preset")],
  theme: {
    extend: {
      // One family per weight: React Native picks a face by family name, not by fontWeight (ADR-023).
      fontFamily: {
        sans: ["IBMPlexSansHebrew_400Regular"],
        "sans-medium": ["IBMPlexSansHebrew_500Medium"],
        "sans-semibold": ["IBMPlexSansHebrew_600SemiBold"],
        "sans-bold": ["IBMPlexSansHebrew_700Bold"],
        "display-semibold": ["PlaypenSansHebrew_600SemiBold"],
        "display-bold": ["PlaypenSansHebrew_700Bold"],
        display: ["PlaypenSansHebrew_800ExtraBold"],
      },
      // The design-system type scale. Playpen (display, title-1, title-2) is for 24px and up only.
      fontSize: {
        display: ["40px", { lineHeight: "46px" }],
        "title-1": ["32px", { lineHeight: "40px" }],
        "title-2": ["24px", { lineHeight: "32px" }],
        "title-3": ["20px", { lineHeight: "26px" }],
        "body-lg": ["20px", { lineHeight: "30px" }],
        body: ["18px", { lineHeight: "28px" }],
        label: ["18px", { lineHeight: "24px" }],
        "label-sm": ["16px", { lineHeight: "20px" }],
        caption: ["15px", { lineHeight: "20px" }],
      },
      colors: {
        border: token("border"),
        input: token("input"),
        ring: token("ring"),
        background: token("background"),
        foreground: token("foreground"),
        primary: { DEFAULT: token("primary"), foreground: token("primary-foreground") },
        secondary: { DEFAULT: token("secondary"), foreground: token("secondary-foreground") },
        destructive: { DEFAULT: token("destructive"), foreground: token("destructive-foreground") },
        muted: { DEFAULT: token("muted"), foreground: token("muted-foreground") },
        accent: { DEFAULT: token("accent"), foreground: token("accent-foreground") },
        popover: { DEFAULT: token("popover"), foreground: token("popover-foreground") },
        card: { DEFAULT: token("card"), foreground: token("card-foreground") },

        canvas: token("canvas"),
        surface: { DEFAULT: token("surface"), muted: token("surface-muted") },
        ink: { DEFAULT: token("ink"), muted: token("ink-muted"), faint: token("ink-faint") },
        "on-ink": token("on-ink"),
        line: { DEFAULT: token("line"), strong: token("line-strong") },
        brand: { DEFAULT: token("brand"), ink: token("brand-ink"), soft: token("brand-soft") },
        success: { DEFAULT: token("success"), soft: token("success-soft") },
        danger: { DEFAULT: token("danger"), soft: token("danger-soft") },
        focus: token("focus"),
        wash: { peach: token("wash-peach"), rose: token("wash-rose"), butter: token("wash-butter") },
        cat: Object.fromEntries(
          categoryColors.map((id) => [
            id,
            { DEFAULT: token(`cat-${id}`), soft: token(`cat-${id}-soft`), ink: token(`cat-${id}-ink`) },
          ])
        ),
      },
      spacing: {
        touch: "48px",
      },
      borderRadius: {
        lg: "var(--radius)",
        md: "calc(var(--radius) - 2px)",
        sm: "calc(var(--radius) - 4px)",
        squircle: "22px",
        tile: "28px",
        sheet: "36px",
      },
      borderWidth: {
        hairline: hairlineWidth(),
      },
    },
  },
  future: {
    hoverOnlyWhenSupported: true,
  },
  plugins: [require("tailwindcss-animate")],
};
