import { describe, expect, it } from "vitest";

import { LINK_EMPTY_MESSAGE, LINK_INVALID_MESSAGE, linkFromInput } from "./link-input";

describe("linkFromInput", () => {
  it("accepts a full web address as it is", () => {
    expect(linkFromInput("  https://www.example.co.il/recipes/shakshuka?x=1  ")).toEqual({
      ok: true,
      url: "https://www.example.co.il/recipes/shakshuka?x=1",
    });
    expect(linkFromInput("http://example.com/r")).toEqual({ ok: true, url: "http://example.com/r" });
  });

  it("takes the first address out of shared text and drops the sentence's punctuation", () => {
    expect(linkFromInput("תראי איזה מתכון! https://example.com/r/12. שווה")).toEqual({
      ok: true,
      url: "https://example.com/r/12",
    });
    expect(linkFromInput("(https://example.com/r)")).toEqual({ ok: true, url: "https://example.com/r" });
  });

  it("adds https:// to an address typed without it", () => {
    expect(linkFromInput("www.example.co.il/shakshuka")).toEqual({
      ok: true,
      url: "https://www.example.co.il/shakshuka",
    });
    expect(linkFromInput("example.com")).toEqual({ ok: true, url: "https://example.com" });
  });

  it("asks for a link when the field is empty", () => {
    expect(linkFromInput("   ")).toEqual({ ok: false, error: LINK_EMPTY_MESSAGE });
  });

  it("stops text, other schemes and embedded credentials on the phone", () => {
    for (const text of [
      "שקשוקה של סבתא",
      "ftp://example.com/r",
      "javascript:alert(1)",
      "https://user:secret@example.com/r",
      `https://example.com/${"a".repeat(2100)}`,
    ]) {
      expect(linkFromInput(text)).toEqual({ ok: false, error: LINK_INVALID_MESSAGE });
    }
  });
});
