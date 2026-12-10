import { describe, expect, it } from "vitest";

import { CHAT_HISTORY_MAX_CHARS, CHAT_HISTORY_MAX_TURN_CHARS, CHAT_HISTORY_MAX_TURNS, searchRequestSchema } from "@mama/shared";

import {
  chatHistory,
  EMPTY_ANSWER,
  isThinking,
  mamaAiHref,
  reduceChat,
  savedRecipeCaption,
  siteName,
  type ChatMessage,
} from "./mama-chat";

const asked = reduceChat([], { type: "ask", cookId: "c1", mamaId: "m1", text: "יש לי ביצים" });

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

describe("savedRecipeCaption", () => {
  const card = { recipeId: "r1", title: "שקשוקה", matchedIngredients: ["ביצים"], missingIngredients: [] as string[] };

  it("lists what an ingredient match is missing, or says nothing is", () => {
    expect(savedRecipeCaption({ ...card, missingIngredients: ["בצל", "פלפל"] })).toBe("חסר: בצל, פלפל");
    expect(savedRecipeCaption(card)).toBe("יש לך את כל המצרכים");
  });

  it("does not claim the cook has everything for a recipe found by name", () => {
    expect(savedRecipeCaption({ ...card, matchedIngredients: [] })).toBe("מהמתכונים ששמרתם");
  });
});

describe("chatHistory", () => {
  const answered = (id: string, text: string): ChatMessage => ({
    id,
    role: "mama",
    status: "answered",
    text,
    savedRecipes: [],
    webRecipes: [],
  });
  const cook = (id: string, text: string): ChatMessage => ({ id, role: "cook", text });

  it("sends each answered question with its answer, oldest first", () => {
    const thread: ChatMessage[] = [
      cook("c1", "יש לי ביצים ובצל"),
      answered("m1", "נסו שקשוקה."),
      cook("c2", "ובלי בצל?"),
      { id: "m2", role: "mama", status: "thinking" },
    ];
    expect(chatHistory(thread)).toEqual([
      { role: "cook", text: "יש לי ביצים ובצל" },
      { role: "mama", text: "נסו שקשוקה." },
    ]);
  });

  it("leaves out a question that failed, so cook and Mama alternate", () => {
    const thread: ChatMessage[] = [
      cook("c1", "מה לבשל?"),
      { id: "m1", role: "mama", status: "failed", text: "החיפוש לא הצליח הפעם. נסו שוב." },
      cook("c2", "יש לי עוף"),
      answered("m2", "נסו עוף בתנור."),
    ];
    expect(chatHistory(thread)).toEqual([
      { role: "cook", text: "יש לי עוף" },
      { role: "mama", text: "נסו עוף בתנור." },
    ]);
  });

  it("keeps the newest pairs within the turn limit", () => {
    const thread = Array.from({ length: 5 }, (_, index) => [
      cook(`c${index}`, `שאלה ${index}`),
      answered(`m${index}`, `תשובה ${index}.`),
    ]).flat();
    const history = chatHistory(thread);
    expect(history).toHaveLength(CHAT_HISTORY_MAX_TURNS);
    expect(history[0]).toEqual({ role: "cook", text: `שאלה ${5 - CHAT_HISTORY_MAX_TURNS / 2}` });
    expect(history.at(-1)).toEqual({ role: "mama", text: "תשובה 4." });
  });

  it("cuts a long answer and drops old pairs whole, so the server always accepts it", () => {
    const long = `${"מילה ".repeat(200)}סוף.`;
    // Both sides long: about 1,000 characters a pair, so three pairs are over the total.
    const thread = Array.from({ length: 3 }, (_, index) => [
      cook(`c${index}`, `שאלה ${index} ${long}`),
      answered(`m${index}`, long),
    ]).flat();
    const history = chatHistory(thread);
    for (const turn of history) {
      expect(turn.text.length).toBeLessThanOrEqual(CHAT_HISTORY_MAX_TURN_CHARS);
    }
    expect(history.reduce((total, turn) => total + turn.text.length, 0)).toBeLessThanOrEqual(CHAT_HISTORY_MAX_CHARS);
    expect(history.map((turn) => turn.role)).toEqual(["cook", "mama", "cook", "mama"]);
    expect(history[0]?.text.startsWith("שאלה 1 ")).toBe(true);
    expect(history[1]?.text.endsWith("…")).toBe(true);
    expect(searchRequestSchema.safeParse({ query: "ובלי בצל?", history }).success).toBe(true);
  });

  it("sends nothing for a new thread", () => {
    expect(chatHistory([])).toEqual([]);
  });
});
