import type { SignInParams } from "@react-native-google-signin/google-signin";
import { Platform } from "react-native";

import { createNonce, hashNonceWithExpo } from "./nonce";
import type { IdTokenProvider } from "./session";

type GoogleSignInOptions = SignInParams & { nonce?: string };

function requiredEnv(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`missing ${name}`);
  }
  return value;
}

export function googleAuthConfigured(): boolean {
  return Boolean(process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID);
}

/** Native Google sign-in. The only provider wired in this phase. */
export function createGoogleIdTokenProvider(): IdTokenProvider {
  return {
    name: "google",
    async signIn(request) {
      const { GoogleSignin, isSuccessResponse } = await import(
        "@react-native-google-signin/google-signin"
      );
      const iosClientId = process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID;
      GoogleSignin.configure({
        webClientId: requiredEnv("EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID"),
        ...(iosClientId ? { iosClientId } : {}),
      });
      if (Platform.OS === "android") {
        await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
      }
      const response = await GoogleSignin.signIn({
        nonce: request.hashedNonce,
      } as GoogleSignInOptions);
      if (!isSuccessResponse(response) || !response.data.idToken) {
        throw new Error("google-sign-in-cancelled");
      }
      return { idToken: response.data.idToken };
    },
  };
}

export async function newNonce(): Promise<{ raw: string; hashed: string }> {
  const { getRandomBytesAsync } = await import("expo-crypto");
  return createNonce(await getRandomBytesAsync(32), hashNonceWithExpo);
}
