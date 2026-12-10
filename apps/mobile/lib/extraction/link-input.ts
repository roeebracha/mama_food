import { sourceUrlSchema } from "@mama/shared";

export const LINK_EMPTY_MESSAGE = "הדביקו כאן את הקישור למתכון.";
export const LINK_INVALID_MESSAGE = "זה לא נראה כמו קישור לדף. העתיקו את הכתובת המלאה של המתכון.";

export type LinkInput = { ok: true; url: string } | { ok: false; error: string };

// A link shared from another app often arrives inside a sentence
// ("check this out https://…"). The first web address in the text wins.
const URL_IN_TEXT = /https?:\/\/[^\s<>"']+/i;
// Punctuation that ends the sentence, not the address.
const TRAILING_PUNCTUATION = /[.,!?;:)\]}"'״׳]+$/u;
// A cook who types the address often leaves out https://.
const BARE_ADDRESS = /^[\p{L}\p{N}-]+(?:\.[\p{L}\p{N}-]+)+(?:[/?#]\S*)?$/u;

/**
 * Turns what the cook pasted or typed into the page address to send, or a
 * Hebrew sentence that says why not. The shape rules are `sourceUrlSchema`,
 * the same ones the API applies, so the phone never sends a link the server
 * would reject for its shape. Whether the server may fetch it is the API's
 * decision.
 */
export function linkFromInput(text: string): LinkInput {
  const trimmed = text.trim();
  if (trimmed.length === 0) {
    return { ok: false, error: LINK_EMPTY_MESSAGE };
  }
  const inText = URL_IN_TEXT.exec(trimmed)?.[0];
  const candidate = inText
    ? inText.replace(TRAILING_PUNCTUATION, "")
    : BARE_ADDRESS.test(trimmed)
      ? `https://${trimmed}`
      : null;
  const parsed = candidate === null ? null : sourceUrlSchema.safeParse(candidate);
  if (!parsed?.success) {
    return { ok: false, error: LINK_INVALID_MESSAGE };
  }
  return { ok: true, url: parsed.data };
}
