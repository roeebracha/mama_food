import type { ExtractionStatus } from "@mama/shared";

import type { ExtractionFailureKind } from "./extraction/failure";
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
  /** Reading has run long: Mama is still at it, and says so without promising when it ends. */
  | "extracting.long"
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
  // The server reports no progress, so this cannot say "almost done": it stays true on a slow job.
  "extracting.long": { pose: "taste", line: "עדיין עובדת על זה…" },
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
 * A job exposes only its status (queued, processing, done, failed) and two timestamps, no
 * progress, so there is nothing real to tie "tasting" to. After this long in `processing` Mama
 * switches from reading to tasting, and her line says she is still working, not that she is
 * nearly done (design/patterns/LoadingState.md).
 */
export const EXTRACTION_LONG_AFTER_MS = 4000;

/**
 * How long until the screen must re-render for Mama to taste, from when it first saw the job
 * processing: null before that, 0 once it is time. The screen sets a timer for this instead of
 * waiting for the next poll.
 */
export function msUntilLongWait(processingSince: number | null, now: number): number | null {
  return processingSince === null ? null : Math.max(0, EXTRACTION_LONG_AFTER_MS - (now - processingSince));
}

/** Mama's state on the processing screen. */
export function extractionState(job: {
  status: ExtractionStatus;
  /** A link job reads a page; anything else reads a photo. */
  fromPage: boolean;
  /** How long the screen has seen the job in `processing`; 0 before that. */
  processingForMs: number;
  /** Whose fault a failed job was (lib/extraction/failure.ts). The input's unless it says otherwise. */
  failureKind?: ExtractionFailureKind;
  /** The screen could not reach the server for several polls in a row. The job may be fine. */
  connectionLost?: boolean;
}): MamaState {
  if (job.connectionLost && job.status !== "done" && job.status !== "failed") {
    return "system_error";
  }
  switch (job.status) {
    case "queued":
      // A page was not photographed, so it gets no snap.
      return job.fromPage ? "extracting" : "photo.sent";
    case "processing":
      return job.processingForMs >= EXTRACTION_LONG_AFTER_MS ? "extracting.long" : "extracting";
    case "done":
      // Shown only for the moment before the screen moves to review.
      return "extracting.long";
    case "failed":
      // Whose fault it was: our side or the network is `oops` with a retry, the input is `confused`.
      return job.failureKind === "system" ? "system_error" : "input_error";
  }
}

/** Mama in the dock while the chat bubble is open. */
export function chatState(chat: { thinking: boolean; lastFailed: boolean }): MamaState {
  if (chat.thinking) {
    return "chatting";
  }
  return chat.lastFailed ? "system_error" : "idle";
}
