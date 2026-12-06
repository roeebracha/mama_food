import { exchangeCodeAsync, makeRedirectUri } from "expo-auth-session";
import { discovery } from "expo-auth-session/providers/google";
import * as WebBrowser from "expo-web-browser";

import type { GoogleIdTokenPrompt, GooglePlatform } from "./google-flow";

WebBrowser.maybeCompleteAuthSession();

/**
 * Authorization-code + PKCE on iOS and Android, so the hashed nonce is a real
 * OAuth parameter. Web uses the implicit id_token response because a web
 * client will not exchange a code without a secret, and the secret stays off
 * the phone.
 */
export function promptGoogleIdToken(platform: GooglePlatform): GoogleIdTokenPrompt {
  return async (request) => {
    const AuthSession = await import("expo-auth-session");
    const useCode = platform !== "web";
    const redirectUri = useCode
      ? request.redirectUri
      : makeRedirectUri({ scheme: "mama" });
    const authRequest = new AuthSession.AuthRequest({
      clientId: request.clientId,
      redirectUri,
      scopes: ["openid", "profile", "email"],
      responseType: useCode ? AuthSession.ResponseType.Code : AuthSession.ResponseType.IdToken,
      usePKCE: useCode,
      extraParams: {
        nonce: request.hashedNonce,
        prompt: "select_account",
      },
    });
    const result = await authRequest.promptAsync(discovery);
    if (result.type === "cancel" || result.type === "dismiss") {
      return "cancelled";
    }
    if (result.type !== "success") {
      throw new Error("google-sign-in-failed");
    }
    if (!useCode) {
      const idToken = result.params.id_token;
      if (!idToken) {
        throw new Error("google-sign-in-failed");
      }
      return { idToken };
    }
    const code = result.params.code;
    const verifier = authRequest.codeVerifier;
    if (!code || !verifier) {
      throw new Error("google-sign-in-failed");
    }
    const exchanged = await exchangeCodeAsync(
      {
        clientId: request.clientId,
        redirectUri,
        code,
        extraParams: {
          code_verifier: verifier,
        },
      },
      discovery,
    );
    if (!exchanged.idToken) {
      throw new Error("google-sign-in-failed");
    }
    return { idToken: exchanged.idToken };
  };
}
