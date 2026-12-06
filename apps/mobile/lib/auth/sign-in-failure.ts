export const GOOGLE_SIGN_IN_FAILURE_MESSAGE = "ההתחברות עם גוגל נכשלה. נסו שוב.";
export const APPLE_SIGN_IN_FAILURE_MESSAGE = "ההתחברות עם Apple נכשלה. נסו שוב.";
export const DEV_SIGN_IN_FAILURE_MESSAGE = "כניסת הפיתוח נכשלה. נסו שוב.";
export const SESSION_EXPIRED_MESSAGE = "פג תוקף ההתחברות. התחברו שוב.";

export type SignInKind = "google" | "apple" | "dev";

const FAILURE_MESSAGE: Record<SignInKind, string> = {
  google: GOOGLE_SIGN_IN_FAILURE_MESSAGE,
  apple: APPLE_SIGN_IN_FAILURE_MESSAGE,
  dev: DEV_SIGN_IN_FAILURE_MESSAGE,
};

const CANCELLED = new Set(["google-sign-in-cancelled", "apple-sign-in-cancelled"]);

/** Short internal codes only. Tokens and the raw nonce must not be logged. */
const SAFE_CODE = /^[a-z0-9-]{1,64}$/;

export function signInFailureCode(error: unknown): string {
  const message = error instanceof Error ? error.message : "";
  return SAFE_CODE.test(message) ? message : "unknown";
}

/**
 * One Hebrew sentence for a failed attempt. Cancellation is not a failure:
 * the cook closed the sheet, so the screen stays quiet.
 * Returns null when nothing should be shown.
 */
export function reportSignInFailure(
  error: unknown,
  kind: SignInKind,
  warn: (line: string) => void = console.warn,
): string | null {
  const code = signInFailureCode(error);
  if (CANCELLED.has(code)) {
    return null;
  }
  warn(`sign-in failed: ${code}`);
  return FAILURE_MESSAGE[kind];
}

let signedOutReason: "expired" | null = null;

export function markSessionExpired(): void {
  signedOutReason = "expired";
}

export function peekSignedOutReason(): "expired" | null {
  return signedOutReason;
}

export function clearSignedOutReason(): void {
  signedOutReason = null;
}

export function missingSignInConfigMessage(input: {
  supabase: boolean;
  google: boolean;
  platform: string;
}): string {
  const missing: string[] = [];
  if (!input.supabase) {
    missing.push("כתובת Supabase", "מפתח anon");
  }
  if (!input.google) {
    missing.push(
      input.platform === "ios"
        ? "מזהה הלקוח של גוגל ל-iOS"
        : input.platform === "android"
          ? "מזהה הלקוח של גוגל ל-Android"
          : "מזהה הלקוח של גוגל",
    );
  }
  if (missing.length === 0) {
    return "";
  }
  return `חסרים משתני סביבה: ${missing.join(", ")}.`;
}
