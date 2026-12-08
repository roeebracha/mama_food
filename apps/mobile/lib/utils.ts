import { clsx, type ClassValue } from "clsx";
import { extendTailwindMerge } from "tailwind-merge";

// Teach tailwind-merge the design-system scale (tailwind.config.js). Without this it reads
// `text-body` as a color and drops `text-foreground` when both are on one element.
const twMerge = extendTailwindMerge({
  extend: {
    classGroups: {
      "font-size": [
        { text: ["display", "title-1", "title-2", "title-3", "body-lg", "body", "label", "label-sm", "caption"] },
      ],
    },
    theme: {
      radius: ["squircle", "tile", "sheet"],
      spacing: ["touch"],
    },
  },
});

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}
