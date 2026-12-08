import { Platform } from "react-native";

import { appleSignInEnabled, buildAppleIdTokenProvider } from "./apple-flow";
import type { IdTokenProvider } from "./session";

const SAFE_CODE = /^[a-z0-9-]{1,64}$/;

export function appleAuthConfigured(): boolean {
  return appleSignInEnabled({
    platform: Platform.OS,
    enabled: process.env.EXPO_PUBLIC_APPLE_SIGN_IN_ENABLED,
  });
}

function isAppleCancel(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code?: unknown }).code === "ERR_REQUEST_CANCELED"
  );
}

/** Sign in with Apple. Hidden until EXPO_PUBLIC_APPLE_SIGN_IN_ENABLED=true, and only on iOS. */
export function createAppleIdTokenProvider(): IdTokenProvider {
  return buildAppleIdTokenProvider(async ({ hashedNonce }) => {
    const AppleAuthentication = await import("expo-apple-authentication");
    try {
      const credential = await AppleAuthentication.signInAsync({
        requestedScopes: [
          AppleAuthentication.AppleAuthenticationScope.FULL_NAME,
          AppleAuthentication.AppleAuthenticationScope.EMAIL,
        ],
        nonce: hashedNonce,
      });
      if (!credential.identityToken) {
        throw new Error("apple-sign-in-failed");
      }
      return { idToken: credential.identityToken };
    } catch (error) {
      if (isAppleCancel(error)) {
        return "cancelled";
      }
      if (error instanceof Error && SAFE_CODE.test(error.message)) {
        throw error;
      }
      throw new Error("apple-sign-in-failed", { cause: error });
    }
  });
}
