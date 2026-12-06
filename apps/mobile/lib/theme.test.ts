import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

import { plateFor, plates, THEME } from "./tokens";

function cssBlock(source: string, selector: string): Record<string, string> {
  const start = source.indexOf(selector);
  const open = source.indexOf("{", start);
  const close = source.indexOf("}", open);
  const body = source.slice(open + 1, close);
  const vars: Record<string, string> = {};
  for (const match of body.matchAll(/--([a-z0-9-]+):\s*([^;]+);/g)) {
    const name = match[1];
    const value = match[2];
    if (name && value) {
      vars[name] = value.trim();
    }
  }
  return vars;
}

function tokenToVar(key: string): string {
  return key.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`);
}

const css = readFileSync(join(dirname(fileURLToPath(import.meta.url)), "../global.css"), "utf8");

describe("theme tokens", () => {
  it("mirrors global.css in both schemes", () => {
    const light = cssBlock(css, ":root");
    const dark = cssBlock(css, ".dark:root");
    for (const scheme of ["light", "dark"] as const) {
      const vars = scheme === "light" ? light : dark;
      for (const [key, value] of Object.entries(THEME[scheme])) {
        const fromCss = vars[tokenToVar(key)];
        expect(fromCss, `${scheme} ${key}`).toBeDefined();
        if (key === "radius") {
          expect(value).toBe(fromCss);
        } else {
          expect(value).toBe(`hsl(${fromCss})`);
        }
      }
    }
  });

  it("gives every plate a dark pair", () => {
    expect(plates.dark).toHaveLength(plates.light.length);
    expect(plateFor("rec-hamin", "light").ink).not.toBe(plateFor("rec-hamin", "light").wash);
    expect(plateFor("rec-hamin", "dark").wash).not.toBe(plateFor("rec-hamin", "light").wash);
  });
});
