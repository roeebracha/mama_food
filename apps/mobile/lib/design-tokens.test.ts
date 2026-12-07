import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

import {
  categoryColor,
  categoryColors,
  colors,
  semanticAliases,
  type ColorScheme,
  type ColorToken,
} from "./design-tokens";

const schemes: ColorScheme[] = ["light", "dark"];

function channels(hex: string): [number, number, number] {
  const value = hex.replace("#", "");
  return [0, 2, 4].map((i) => Number.parseInt(value.slice(i, i + 2), 16)) as [number, number, number];
}

function luminance(hex: string): number {
  const [r, g, b] = channels(hex).map((c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
}

function hslToHex(h: number, s: number, l: number): string {
  const sat = s / 100;
  const light = l / 100;
  const k = (n: number) => (n + h / 30) % 12;
  const a = sat * Math.min(light, 1 - light);
  const f = (n: number) => light - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  return `#${[f(0), f(8), f(4)].map((x) => Math.round(x * 255).toString(16).padStart(2, "0")).join("")}`;
}

// Text pairs from the design system: 4.5:1 for text, 3:1 for large text, borders, rings and marks.
const TEXT_ON: [ColorToken, ColorToken[]][] = [
  ["ink", ["canvas", "surface", "surface-muted", "wash-peach", "wash-rose", "wash-butter", "brand-soft", "success-soft", "danger-soft"]],
  ["ink-muted", ["canvas", "surface", "surface-muted"]],
  ["on-ink", ["ink"]],
  ["brand-ink", ["canvas", "surface", "brand-soft"]],
  ["success", ["canvas", "surface", "success-soft"]],
  ["danger", ["canvas", "surface", "danger-soft"]],
  ...categoryColors.map(
    (id) => [`cat-${id}-ink`, [`cat-${id}-soft`, "surface"]] as [ColorToken, ColorToken[]]
  ),
];
const MARK_ON: [ColorToken, ColorToken[]][] = [
  ["brand", ["canvas", "surface"]],
  ["focus", ["canvas", "surface", "surface-muted"]],
  ["line-strong", ["canvas", "surface"]],
];

describe("design tokens", () => {
  for (const scheme of schemes) {
    it(`keeps text legible in ${scheme}`, () => {
      for (const [fg, grounds] of TEXT_ON) {
        for (const bg of grounds) {
          expect(contrast(colors[scheme][fg], colors[scheme][bg]), `${fg} on ${bg}`).toBeGreaterThanOrEqual(4.5);
        }
      }
      for (const [fg, grounds] of MARK_ON) {
        for (const bg of grounds) {
          expect(contrast(colors[scheme][fg], colors[scheme][bg]), `${fg} on ${bg}`).toBeGreaterThanOrEqual(3);
        }
      }
    });
  }

  it("matches global.css, so NativeWind and JS show the same colors", () => {
    const globalCss = readFileSync(new URL("../global.css", import.meta.url), "utf8");
    const [light, dark] = globalCss.split(".dark:root");
    const blocks: Record<ColorScheme, string> = { light: light ?? "", dark: dark ?? "" };

    for (const scheme of schemes) {
      const expected: [string, ColorToken][] = [
        ...Object.entries(semanticAliases),
        ...(Object.keys(colors[scheme]) as ColorToken[]).filter((name) => name !== "scrim").map(
          (name) => [name, name] as [string, ColorToken]
        ),
      ];
      for (const [variable, token] of expected) {
        const match = new RegExp(`--${variable}: ([\\d.]+) ([\\d.]+)% ([\\d.]+)%;`).exec(blocks[scheme]);
        expect(match, `--${variable} in ${scheme}`).not.toBeNull();
        const [, h, s, l] = match as RegExpExecArray;
        const css = channels(hslToHex(Number(h), Number(s), Number(l)));
        const js = channels(colors[scheme][token]);
        css.forEach((value, i) => expect(Math.abs(value - (js[i] ?? 0)), `--${variable} in ${scheme}`).toBeLessThanOrEqual(1));
      }
    }
  });

  it("gives a category the same color every time", () => {
    expect(categoryColor("cat-1")).toBe(categoryColor("cat-1"));
    const seen = new Set(["a", "b", "c", "d", "e", "f", "g", "h"].map(categoryColor));
    for (const color of seen) {
      expect(categoryColors).toContain(color);
    }
    expect(seen.size).toBeGreaterThan(1);
  });
});
