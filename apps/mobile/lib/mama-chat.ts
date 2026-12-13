import type { SavedRecipeMatch, SearchResult, WebRecipe } from "@mama/shared";

/**
 * One bubble in the mamaAI chat. The server keeps no history: each question is
 * its own search. The thread lives in memory on the phone, shared by the bubble by
 * the dock and the mamaAI tab, and is cleared when the cook changes.
 */
export type ChatMessage =
  | { id: string; role: "cook"; text: string }
  | { id: string; role: "mama"; status: "thinking" }
  | {
      id: string;
      role: "mama";
      status: "answered";
      text: string;
      savedRecipes: SavedRecipeMatch[];
      webRecipes: WebRecipe[];
    }
  | { id: string; role: "mama"; status: "failed"; text: string };

export type ChatAction =
  | { type: "ask"; cookId: string; mamaId: string; text: string }
  | { type: "answered"; mamaId: string; result: SearchResult }
  | { type: "failed"; mamaId: string; message: string }
  /** A new cook signed in: the thread was someone else's. */
  | { type: "reset" };

export const EMPTY_ANSWER = "לא מצאתי משהו מתאים. נסו לספר לי עוד מצרך או סוג מנה.";

export function reduceChat(messages: readonly ChatMessage[], action: ChatAction): ChatMessage[] {
  switch (action.type) {
    case "ask":
      return [
        ...messages,
        { id: action.cookId, role: "cook", text: action.text },
        { id: action.mamaId, role: "mama", status: "thinking" },
      ];
    case "answered": {
      const { answer, savedRecipes, webRecipes } = action.result;
      return messages.map((message) =>
        message.id === action.mamaId
          ? {
              id: message.id,
              role: "mama",
              status: "answered",
              text: answer.trim() || EMPTY_ANSWER,
              savedRecipes,
              webRecipes,
            }
          : message,
      );
    }
    case "reset":
      return [];
    case "failed":
      return messages.map((message) =>
        message.id === action.mamaId
          ? { id: message.id, role: "mama", status: "failed", text: action.message }
          : message,
      );
  }
}

/**
 * The id of the failed answer Mama is still sorry about, or null. It is the last message
 * while it failed, until the cook acknowledges it by typing (`acknowledgedId`); asking again
 * adds new messages, so it clears by itself then.
 */
export function failedAnswerId(messages: readonly ChatMessage[], acknowledgedId: string | null): string | null {
  const last = messages.at(-1);
  return last?.role === "mama" && last.status === "failed" && last.id !== acknowledgedId ? last.id : null;
}

/** True while Mama is still answering, so the input does not send a second question. */
export function isThinking(messages: readonly ChatMessage[]): boolean {
  return messages.some((message) => message.role === "mama" && message.status === "thinking");
}

/** "www.example.co.il/..." becomes "example.co.il", for the line under a web card. */
export function siteName(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

/**
 * The way into mamaAI from anywhere in the app. The tab opens it with no
 * question. Another screen can pass one, and it is asked on arrival. `at`
 * makes the same question from the same screen count as a new one.
 */
export function mamaAiHref(question?: string, at: number = Date.now()) {
  const q = question?.trim();
  return q
    ? ({ pathname: "/mama-ai", params: { q, at: String(at) } } as const)
    : ({ pathname: "/mama-ai" } as const);
}

export const STARTER_QUESTIONS = [
  "יש לי ביצים, עגבניות ובצל. מה להכין?",
  "מה אפשר לבשל עם עוף ואורז?",
  "רעיון חדש לעוגה לשבת",
] as const;
