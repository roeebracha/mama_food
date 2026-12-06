import { describe, expect, it } from "vitest";

import { extractionPrompt } from "./prompt";

describe("extraction prompt", () => {
  it("keeps the original language and asks for normalized amounts and ordered steps", () => {
    const prompt = extractionPrompt("handwritten");
    expect(prompt).toContain("source type is handwritten");
    expect(prompt).toContain("Do not translate");
    expect(prompt).toContain("A Hebrew recipe stays in Hebrew");
    expect(prompt).toContain("חצי is 0.5");
    expect(prompt).toContain("כפית");
    expect(prompt).toContain("כוסות to כוס");
    expect(prompt).toContain("one string each, in the order they should be done");
    expect(prompt).toContain("Do not invent ingredients");
    expect(prompt).not.toContain("Write the title");
  });
});
