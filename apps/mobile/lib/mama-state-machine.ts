import type { ExtractionStatus } from "@mama/shared";

import type { MamaPose } from "./mama-poses";

/**
 * How Mama looks in every state of the app (MAM-3, ADR-025). This is the one table from
 * an app state to a pose and a line; screens report the state, and neither a screen nor
 * the stage picks a pose itself. The director (lib/mama-director.ts) decides *whether* a
 * reaction plays; this decides how every state, reactions included, looks.
 *
 * Lines are in Mama's voice (design/README.md, Content fundamentals): first person, feminine.
 */

export type MamaState =
  /** Nothing is happening: the dock, an empty chat. */
  | "idle"
  /** A wait of a second or more: lists, sync. */
  | "loading"
  /** A photo was sent and waits in the queue. */
  | "photo.sent"
  /** A photo or a page is being read. */
  | "extracting"
  /** Reading has run long enough that it is the last stretch. */
  | "extracting.finishing"
  /** A search or filter found nothing. */
  | "searching"
  /** Nothing here yet, and nothing on screen to point at. */
  | "empty"
  /** Nothing here yet: point the cook at the control that fills the screen (a coach mark). */
  | "coach"
  /** Mama is answering in the chat. */
  | "chatting"
  /** The input was the problem: a photo or a page with no readable recipe. */
  | "input_error"
  /** Our side or the network failed. Offline is this too, until the app detects the network. */
  | "system_error"
  /** Reactions, played once in the dock (lib/mama-director.ts). */
  | "welcome"
  | "recipe.opened"
  | "recipe.saved"
  | "milestone"
  /** Named ahead of their screens (favourites, cooking timers). */
  | "favorited"
  | "timer";

export type MamaLook = { pose: MamaPose; line: string };

export const MAMA_LOOKS: Record<MamaState, MamaLook> = {
  idle: { pose: "idle", line: "מה מבשלים היום?" },
  loading: { pose: "stir", line: "רגע, אני מערבבת…" },
  "photo.sent": { pose: "snap", line: "צילמתי!" },
  extracting: { pose: "read", line: "קוראת את המתכון…" },
  "extracting.finishing": { pose: "taste", line: "עוד רגע, טועמת…" },
  searching: { pose: "search", line: "מחפשת…" },
  empty: { pose: "sleep", line: "עוד אין פה מתכונים" },
  coach: { pose: "point", line: "לחצו כאן כדי להוסיף מתכון" },
  chatting: { pose: "read", line: "מאמא חושבת…" },
  input_error: { pose: "confused", line: "לא הצלחתי לקרוא את התמונה" },
  system_error: { pose: "oops", line: "אוי, משהו השתבש. ננסה שוב?" },
  welcome: { pose: "wave", line: "שלום! איזה כיף שחזרתם" },
  "recipe.opened": { pose: "chefs-kiss", line: "איזה טעים!" },
  "recipe.saved": { pose: "thumbs", line: "נשמר!" },
  milestone: { pose: "celebrate", line: "מזל טוב! המתכון הראשון שלכם" },
  favorited: { pose: "love", line: "נוסף למועדפים" },
  timer: { pose: "timer", line: "הגיע הזמן לבדוק את התנור!" },
};

export function mamaLook(state: MamaState): MamaLook {
  return MAMA_LOOKS[state];
}

/**
 * The server reports no progress inside a job, so after this long in `processing` Mama
 * switches from reading to tasting: the last stretch (design/patterns/LoadingState.md).
 */
export const EXTRACTION_FINISHING_AFTER_MS = 4000;

/** Mama's state on the processing screen. */
export function extractionState(job: {
  status: ExtractionStatus;
  /** A link job reads a page; anything else reads a photo. */
  fromPage: boolean;
  /** How long the screen has seen the job in `processing`; 0 before that. */
  processingForMs: number;
}): MamaState {
  switch (job.status) {
    case "queued":
      // A page was not photographed, so it gets no snap.
      return job.fromPage ? "extracting" : "photo.sent";
    case "processing":
      return job.processingForMs >= EXTRACTION_FINISHING_AFTER_MS ? "extracting.finishing" : "extracting";
    case "done":
      // Shown only for the moment before the screen moves to review.
      return "extracting.finishing";
    case "failed":
      // A failed job does not yet say whether the input or our system failed; until it
      // does (a follow-up to MAM-3), every failure is shown as the input's.
      return "input_error";
  }
}

/** Mama in the dock while the chat bubble is open. */
export function chatState(chat: { thinking: boolean; lastFailed: boolean }): MamaState {
  if (chat.thinking) {
    return "chatting";
  }
  return chat.lastFailed ? "system_error" : "idle";
}
