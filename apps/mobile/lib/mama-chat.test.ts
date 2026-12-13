import { describe, expect, it } from "vitest";

import { EMPTY_ANSWER, failedAnswerId, isThinking, mamaAiHref, reduceChat, siteName, type ChatMessage } from "./mama-chat";

const asked = reduceChat([], { type: "ask", cookId: "c1", mamaId: "m1", text: "יש לי ביצים" });

describe("failedAnswerId", () => {
  const failed = reduceChat(asked, { type: "failed", mamaId: "m1", message: "אוי" });

  it("names the last answer while it failed", () => {
    expect(failedAnswerId(failed, null)).toBe("m1");
    expect(failedAnswerId([], null)).toBeNull();
    expect(failedAnswerId(asked, null)).toBeNull();
  });

  it("goes quiet once the cook acknowledges it by typing, and stays quiet for that answer", () => {
    expect(failedAnswerId(failed, "m1")).toBeNull();
  });

  it("clears when the cook asks again, and returns for the next failure", () => {
    const again = reduceChat(failed, { type: "ask", cookId: "c2", mamaId: "m2", text: "ועכשיו בלי בצל?" });
    expect(failedAnswerId(again, null)).toBeNull();
    const failedAgain = reduceChat(again, { type: "failed", mamaId: "m2", message: "אוי" });
    expect(failedAnswerId(failedAgain, "m1")).toBe("m2");
  });
});

describe("reduceChat", () => {
  it("adds the cook's bubble and a thinking bubble from Mama", () => {
    expect(asked).toEqual([
      { id: "c1", role: "cook", text: "יש לי ביצים" },
      { id: "m1", role: "mama", status: "thinking" },
    ]);
    expect(isThinking(asked)).toBe(true);
  });

  it("replaces only the thinking bubble with the answer and its cards", () => {
    const saved = [{ recipeId: "r1", title: "שקשוקה", matchedIngredients: ["ביצים"], missingIngredients: ["בצל"] }];
    const next = reduceChat(asked, {
      type: "answered",
      mamaId: "m1",
      result: { answer: " יש לך שקשוקה. ", savedRecipes: saved, webRecipes: [] },
    });
    expect(next[0]).toBe(asked[0]);
    expect(next[1]).toEqual({
      id: "m1",
      role: "mama",
      status: "answered",
      text: "יש לך שקשוקה.",
      savedRecipes: saved,
      webRecipes: [],
    });
    expect(isThinking(next)).toBe(false);
  });

  it("never shows an empty bubble", () => {
    const next = reduceChat(asked, {
      type: "answered",
      mamaId: "m1",
      result: { answer: "  ", savedRecipes: [], webRecipes: [] },
    });
    expect((next[1] as Extract<ChatMessage, { status: "answered" }>).text).toBe(EMPTY_ANSWER);
  });

  it("clears the thread for a new cook, and drops a late answer to the old one", () => {
    const cleared = reduceChat(asked, { type: "reset" });
    expect(cleared).toEqual([]);
    const late = reduceChat(cleared, {
      type: "answered",
      mamaId: "m1",
      result: { answer: "שקשוקה", savedRecipes: [], webRecipes: [] },
    });
    expect(late).toEqual([]);
  });

  it("turns the thinking bubble into a failure sentence", () => {
    const next = reduceChat(asked, { type: "failed", mamaId: "m1", message: "נסו שוב." });
    expect(next[1]).toEqual({ id: "m1", role: "mama", status: "failed", text: "נסו שוב." });
  });
});

describe("mamaAiHref", () => {
  it("opens the chat empty, or with a question to ask on arrival", () => {
    expect(mamaAiHref()).toEqual({ pathname: "/mama-ai" });
    expect(mamaAiHref("   ")).toEqual({ pathname: "/mama-ai" });
    expect(mamaAiHref(" מה עם עוף? ", 42)).toEqual({ pathname: "/mama-ai", params: { q: "מה עם עוף?", at: "42" } });
  });
});

describe("siteName", () => {
  it("shows the host without www, and falls back to the text", () => {
    expect(siteName("https://www.example.co.il/recipe/1")).toBe("example.co.il");
    expect(siteName("not a url")).toBe("not a url");
  });
});
