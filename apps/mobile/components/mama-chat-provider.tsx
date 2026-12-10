import { useAuth } from "@/components/auth-provider";
import { askMama, searchErrorMessage, SEARCH_UNAVAILABLE_MESSAGE } from "@/lib/api/search";
import { runWithLiveSession } from "@/lib/auth/live-session";
import { createId } from "@/lib/ids";
import { chatHistory, isThinking, reduceChat, type ChatMessage } from "@/lib/mama-chat";
import { createContext, useCallback, useContext, useEffect, useMemo, useReducer, useRef, type ReactNode } from "react";

type MamaChatValue = {
  messages: ChatMessage[];
  /** Mama is answering; a second question waits. */
  thinking: boolean;
  /** Ask Mama. Blank text is ignored. */
  ask: (text: string) => void;
};

const MamaChatContext = createContext<MamaChatValue | null>(null);

/**
 * One conversation with Mama, seen through two windows: the bubble by the dock and the
 * mamaAI tab. "Continue in the full chat" is navigation, not a second request. The server
 * keeps no history (ADR-024); the thread is in memory, each question carries its last
 * turns, and it is cleared when the cook changes.
 */
export function MamaChatProvider({ children }: { children: ReactNode }) {
  const { userId } = useAuth();
  const [messages, dispatch] = useReducer(reduceChat, []);
  // Read at ask time, so `ask` stays stable and still sends the thread as it is now.
  const latest = useRef(messages);
  useEffect(() => {
    latest.current = messages;
  }, [messages]);

  useEffect(() => {
    dispatch({ type: "reset" });
  }, [userId]);

  const ask = useCallback((text: string) => {
    const question = text.trim();
    if (!question) {
      return;
    }
    const history = chatHistory(latest.current);
    const mamaId = createId("mama");
    dispatch({ type: "ask", cookId: createId("cook"), mamaId, text: question });
    void runWithLiveSession((token) => askMama(token, question, history))
      .then((result) => {
        dispatch(
          result
            ? { type: "answered", mamaId, result }
            : { type: "failed", mamaId, message: SEARCH_UNAVAILABLE_MESSAGE },
        );
      })
      .catch((error: unknown) => {
        dispatch({ type: "failed", mamaId, message: searchErrorMessage(error) });
      });
  }, []);

  const value = useMemo(() => ({ messages, thinking: isThinking(messages), ask }), [messages, ask]);
  return <MamaChatContext.Provider value={value}>{children}</MamaChatContext.Provider>;
}

export function useMamaChat(): MamaChatValue {
  const value = useContext(MamaChatContext);
  if (!value) {
    throw new Error("useMamaChat must be used inside MamaChatProvider");
  }
  return value;
}
