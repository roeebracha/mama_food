export const SIGN_IN_FAILURE_MESSAGE = "ההתחברות עם גוגל נכשלה. נסי שוב.";

/** Short internal codes only. Tokens and the raw nonce must not be logged. */
const SAFE_CODE = /^[a-z0-9-]{1,64}$/;

export function signInFailureCode(error: unknown): string {
  const message = error instanceof Error ? error.message : "";
  return SAFE_CODE.test(message) ? message : "unknown";
}

export function reportSignInFailure(
  error: unknown,
  warn: (line: string) => void = console.warn,
): string {
  warn(`sign-in failed: ${signInFailureCode(error)}`);
  return SIGN_IN_FAILURE_MESSAGE;
}
