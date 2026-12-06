import { existsSync } from "node:fs";
import { createCanvas, GlobalFonts } from "@napi-rs/canvas";

import type { SyntheticRecipe } from "./synthetic-recipes";

const WIDTH = 1200;
const PADDING = 80;
const TITLE_SIZE = 78;
const BODY_SIZE = 46;
const LINE = 76;

const REGULAR_CANDIDATES = [
  "/usr/share/fonts/truetype/noto/NotoSansHebrew-Regular.ttf",
  "/usr/share/fonts/truetype/noto/NotoSerifHebrew-Regular.ttf",
  "/Library/Fonts/Arial Unicode.ttf",
  "/System/Library/Fonts/Supplemental/Arial Unicode.ttf",
  "/System/Library/Fonts/Supplemental/Arial Hebrew.ttf",
];

const BOLD_CANDIDATES = [
  "/usr/share/fonts/truetype/noto/NotoSansHebrew-Bold.ttf",
  "/usr/share/fonts/truetype/noto/NotoSerifHebrew-Bold.ttf",
];

const FAMILY = "RecipeHebrew";

function firstExisting(candidates: readonly string[]): string | null {
  for (const candidate of candidates) {
    if (existsSync(candidate)) {
      return candidate;
    }
  }
  return null;
}

let fontsReady = false;

function ensureFonts(): void {
  if (fontsReady) {
    return;
  }
  const regular = process.env.HEBREW_FONT?.trim() || firstExisting(REGULAR_CANDIDATES);
  if (!regular) {
    throw new Error(
      "Hebrew font not found. Install Noto Sans Hebrew, or set HEBREW_FONT to a .ttf path.",
    );
  }
  const bold = firstExisting(BOLD_CANDIDATES) ?? regular;
  const regularKey = GlobalFonts.registerFromPath(regular, FAMILY, { weight: 400 });
  const boldKey = GlobalFonts.registerFromPath(bold, FAMILY, { weight: 700 });
  if (!regularKey || !boldKey) {
    throw new Error(`Could not register the Hebrew font at ${regular}`);
  }
  fontsReady = true;
}

type Line = { text: string; weight: 400 | 700; size: number };

function cardLines(recipe: SyntheticRecipe): Line[] {
  return [
    { text: recipe.title, weight: 700, size: TITLE_SIZE },
    { text: recipe.servingsLabel, weight: 400, size: BODY_SIZE },
    { text: "מצרכים", weight: 700, size: BODY_SIZE },
    ...recipe.ingredients.map((item) => ({ text: item.line, weight: 400 as const, size: BODY_SIZE })),
    { text: "אופן ההכנה", weight: 700, size: BODY_SIZE },
    ...recipe.steps.map((step, index) => ({
      text: `${index + 1}. ${step}`,
      weight: 400 as const,
      size: BODY_SIZE,
    })),
  ];
}

function wrapLine(measure: { font: string; measureText: (text: string) => { width: number } }, line: Line, maxWidth: number): Line[] {
  measure.font = `${line.weight} ${line.size}px ${FAMILY}`;
  const words = line.text.split(/\s+/).filter((word) => word.length > 0);
  const lines: Line[] = [];
  let current = "";
  for (const word of words) {
    const next = current ? `${current} ${word}` : word;
    if (measure.measureText(next).width <= maxWidth || current.length === 0) {
      current = next;
      continue;
    }
    lines.push({ ...line, text: current });
    current = word;
  }
  if (current) {
    lines.push({ ...line, text: current });
  }
  return lines.length > 0 ? lines : [line];
}

/** A cream recipe card. The bytes are a JPEG a vision model can read. */
export function renderRecipeJpeg(recipe: SyntheticRecipe): Uint8Array {
  ensureFonts();
  const measure = createCanvas(WIDTH, 32).getContext("2d");
  const maxWidth = WIDTH - PADDING * 2;
  const lines = cardLines(recipe).flatMap((line) => wrapLine(measure, line, maxWidth));
  const height = PADDING * 2 + lines.length * LINE;
  const canvas = createCanvas(WIDTH, height);
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#fff8ef";
  ctx.fillRect(0, 0, WIDTH, height);
  ctx.strokeStyle = "#c4a574";
  ctx.lineWidth = 8;
  ctx.strokeRect(24, 24, WIDTH - 48, height - 48);
  ctx.direction = "rtl";
  ctx.textAlign = "right";
  ctx.textBaseline = "top";
  ctx.fillStyle = "#1c1917";
  let y = PADDING;
  for (const line of lines) {
    ctx.font = `${line.weight} ${line.size}px ${FAMILY}`;
    ctx.fillText(line.text, WIDTH - PADDING, y);
    y += LINE;
  }
  return canvas.toBuffer("image/jpeg", 90);
}
