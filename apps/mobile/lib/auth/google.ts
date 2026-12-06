import { Platform } from "react-native";

import {
  buildGoogleIdTokenProvider,
  googleClientsConfigured,
  googlePlatform,
  type GoogleClientEnv,
} from "./google-flow";
import { createNonce, hashNonceWithExpo } from "./nonce";
import type { IdTokenProvider } from "./session";

function readGoogleEnv(): GoogleClientEnv {
  return {
    iosClientId: process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID,
    androidClientId: process.env.EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID,
    webClientId: process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID,
  };
}

export function googleAuthConfigured(): boolean {
  return googleClientsConfigured(googlePlatform(Platform.OS), readGoogleEnv());
}

/** Google ID token for Supabase. The hashed nonce is sent on the OAuth request. */
export function createGoogleIdTokenProvider(): IdTokenProvider {
  const platform = googlePlatform(Platform.OS);
  return buildGoogleIdTokenProvider({
    platform,
    env: readGoogleEnv(),
    prompt: async (request) => {
      const { promptGoogleIdToken } = await import("./google-browser");
      return promptGoogleIdToken(platform)(request);
    },
  });
}

export async function newNonce(): Promise<{ raw: string; hashed: string }> {
  const { getRandomBytesAsync } = await import("expo-crypto");
  return createNonce(await getRandomBytesAsync(32), hashNonceWithExpo);
}
