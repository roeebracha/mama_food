import { describe, expect, it } from "vitest";

import { draftFileName } from "./output";

describe("draftFileName", () => {
  it("joins the photo stem and a file-safe model id", () => {
    expect(draftFileName("IMG_5707.JPG", "openai/gpt-4.1")).toBe("IMG_5707.openai-gpt-4.1.json");
    expect(draftFileName("cake.png", "google/gemini-3.5-flash")).toBe(
      "cake.google-gemini-3.5-flash.json",
    );
  });
});
