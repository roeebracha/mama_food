import {
  CHAT_HISTORY_MAX_CHARS,
  CHAT_HISTORY_MAX_TURN_CHARS,
  CHAT_HISTORY_MAX_TURNS,
  type ChatTurn,
  type SavedRecipeMatch,
  type SearchResult,
  type WebRecipe,
} from "@mama/shared";

/**
 * One bubble in the mamaAI chat. The server keeps no history: the thread lives
 * in memory on the phone, shared by the bubble by the dock and the mamaAI tab,
 * and is cleared when the cook changes. Each question carries the last turns
 * (`chatHistory`) so a follow-up has its context.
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

/** Cut to the server's per-turn limit, at a word, with an ellipsis. */
function fitTurn(text: string): string {
  const line = text.trim();
  if (line.length <= CHAT_HISTORY_MAX_TURN_CHARS) {
    return line;
  }
  const cut = line.slice(0, CHAT_HISTORY_MAX_TURN_CHARS - 1);
  const space = cut.lastIndexOf(" ");
  return `${(space > CHAT_HISTORY_MAX_TURN_CHARS / 2 ? cut.slice(0, space) : cut).trimEnd()}…`;
}

/**
 * The turns sent with the next question, oldest first. Only a question Mama
 * answered, with that answer: a failed or pending one is left out, so cook and
 * Mama alternate. The newest pairs win, and a pair is dropped whole, until the
 * server's limits (`searchRequestSchema`) hold.
 */
export function chatHistory(messages: readonly ChatMessage[]): ChatTurn[] {
  const pairs: [ChatTurn, ChatTurn][] = [];
  messages.forEach((message, index) => {
    const answer = messages[index + 1];
    if (message.role === "cook" && answer?.role === "mama" && answer.status === "answered") {
      pairs.push([
        { role: "cook", text: fitTurn(message.text) },
        { role: "mama", text: fitTurn(answer.text) },
      ]);
    }
  });
  const kept: [ChatTurn, ChatTurn][] = [];
  let chars = 0;
  for (const pair of pairs.reverse()) {
    const size = pair[0].text.length + pair[1].text.length;
    if ((kept.length + 1) * 2 > CHAT_HISTORY_MAX_TURNS || chars + size > CHAT_HISTORY_MAX_CHARS) {
      break;
    }
    kept.unshift(pair);
    chars += size;
  }
  return kept.flat();
}

/** True while Mama is still answering, so the input does not send a second question. */
export function isThinking(messages: readonly ChatMessage[]): boolean {
  return messages.some((message) => message.role === "mama" && message.status === "thinking");
}

/**
 * The line under a saved-recipe card. A recipe Mama found by name or read is
 * not an ingredient match (both lists are empty), so it says nothing about
 * what is missing.
 */
export function savedRecipeCaption(recipe: SavedRecipeMatch): string {
  if (recipe.matchedIngredients.length === 0) {
    return "מהמתכונים ששמרתם";
  }
  const missing = recipe.missingIngredients;
  return missing.length === 0 ? "יש לך את כל המצרכים" : `חסר: ${missing.join(", ")}`;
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
