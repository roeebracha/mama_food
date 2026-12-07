import { reversedGoogleScheme } from "./google-scheme.cjs";
import type { IdTokenProvider } from "./session";

export { reversedGoogleScheme };

export type GooglePlatform = "ios" | "android" | "web";

export type GoogleClientEnv = {
  iosClientId?: string;
  androidClientId?: string;
  webClientId?: string;
};

export type GoogleIdTokenPrompt = (request: {
  clientId: string;
  redirectUri: string;
  hashedNonce: string;
}) => Promise<{ idToken: string } | "cancelled">;

export function googlePlatform(os: string): GooglePlatform {
  if (os === "ios" || os === "android") {
    return os;
  }
  return "web";
}

/**
 * Redirect Google documents for installed apps. The native Google Sign-In
 * module does not use this; the authorization-code flow does.
 */
export function googleRedirectUri(clientId: string): string {
  const scheme = reversedGoogleScheme(clientId);
  if (!scheme) {
    throw new Error("google-client-id");
  }
  return `${scheme}:/oauth2redirect`;
}

export function googleClientIdFor(platform: GooglePlatform, env: GoogleClientEnv): string | null {
  const id =
    platform === "ios"
      ? env.iosClientId
      : platform === "android"
        ? env.androidClientId
        : env.webClientId;
  if (!id || !reversedGoogleScheme(id)) {
    return null;
  }
  return id;
}

export function googleClientsConfigured(platform: GooglePlatform, env: GoogleClientEnv): boolean {
  return googleClientIdFor(platform, env) !== null;
}

/**
 * The original `@react-native-google-signin` `signIn` ignores a nonce argument:
 * iOS calls the SDK without one, and Android's legacy client has no nonce API.
 * This provider asks Google's authorization endpoint, which copies `nonce`
 * into the ID token. Supabase then hashes the raw nonce and compares.
 */
export function buildGoogleIdTokenProvider(input: {
  platform: GooglePlatform;
  env: GoogleClientEnv;
  prompt: GoogleIdTokenPrompt;
}): IdTokenProvider {
  return {
    name: "google",
    async signIn(request) {
      const clientId = googleClientIdFor(input.platform, input.env);
      if (!clientId) {
        throw new Error("missing-google-config");
      }
      const result = await input.prompt({
        clientId,
        redirectUri: googleRedirectUri(clientId),
        hashedNonce: request.hashedNonce,
      });
      if (result === "cancelled") {
        throw new Error("google-sign-in-cancelled");
      }
      return { idToken: result.idToken };
    },
  };
}
