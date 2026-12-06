import type { IdTokenProvider } from "./session";

/** The button exists only on iOS, and only when the owner has turned the flag on. */
export function appleSignInEnabled(input: { platform: string; enabled: string | undefined }): boolean {
  return input.platform === "ios" && input.enabled === "true";
}

export type ApplePrompt = (request: { hashedNonce: string }) => Promise<{ idToken: string } | "cancelled">;

/**
 * Apple's native request stores the nonce string we pass. We pass the SHA-256
 * hex. Supabase hashes the raw nonce and compares it to that claim.
 */
export function buildAppleIdTokenProvider(prompt: ApplePrompt): IdTokenProvider {
  return {
    name: "apple",
    async signIn(request) {
      const result = await prompt({ hashedNonce: request.hashedNonce });
      if (result === "cancelled") {
        throw new Error("apple-sign-in-cancelled");
      }
      return { idToken: result.idToken };
    },
  };
}
