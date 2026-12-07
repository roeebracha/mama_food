import { describe, expect, it } from "vitest";

import { cn } from "./utils";

describe("cn", () => {
  it("keeps the text color when a design-system size is added", () => {
    expect(cn("text-foreground text-body", "text-display")).toBe("text-foreground text-display");
  });

  it("lets a later color win without dropping the size", () => {
    expect(cn("text-foreground text-label", "text-brand-ink")).toBe("text-label text-brand-ink");
  });

  it("swaps the font family when a Text variant changes it", () => {
    expect(cn("font-sans text-body", "font-display text-display")).toBe("font-display text-display");
  });

  it("treats the named radii as one group", () => {
    expect(cn("rounded-lg", "rounded-tile")).toBe("rounded-tile");
  });
});
