import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

import { colors } from "./design-tokens";

type SplashConfig = {
  image: string;
  backgroundColor: string;
  dark: { image: string; backgroundColor: string };
};

const appJson = JSON.parse(readFileSync(new URL("../app.json", import.meta.url), "utf8")) as {
  expo: {
    icon: string;
    android: { adaptiveIcon: { foregroundImage: string; backgroundColor: string } };
    web: { favicon: string };
    plugins: (string | [string, unknown])[];
  };
};
const { expo } = appJson;
const splash = expo.plugins.find(
  (plugin): plugin is [string, SplashConfig] => Array.isArray(plugin) && plugin[0] === "expo-splash-screen"
)?.[1];

describe("app.json brand assets (ADR-023)", () => {
  it("paints the icon and splash grounds with design-system colors", () => {
    expect(expo.android.adaptiveIcon.backgroundColor.toLowerCase()).toBe(colors.light.brand);
    expect(splash?.backgroundColor.toLowerCase()).toBe(colors.light.canvas);
    expect(splash?.dark.backgroundColor.toLowerCase()).toBe(colors.dark.canvas);
  });

  it("points at image files that exist", () => {
    const paths = [
      expo.icon,
      expo.android.adaptiveIcon.foregroundImage,
      expo.web.favicon,
      splash?.image ?? "missing",
      splash?.dark.image ?? "missing",
    ];
    for (const path of paths) {
      expect(() => readFileSync(new URL(`../${path.replace(/^\.\//, "")}`, import.meta.url), "utf8"), path).not.toThrow();
    }
  });
});
