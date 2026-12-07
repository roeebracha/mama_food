import { idTokenNonce } from "./nonce";

export type AuthProviderName = "google" | "apple";

/** One native provider. Google is the only implementation in this phase. */
export interface IdTokenProvider {
  readonly name: AuthProviderName;
  signIn(request: { rawNonce: string; hashedNonce: string }): Promise<{ idToken: string }>;
}

export type AuthState = {
  status: "loading" | "signedOut" | "signedIn" | "unconfigured";
  userId: string | null;
};

export type AuthEvent =
  | { type: "configured"; userId: string | null }
  | { type: "missing-config" }
  | { type: "signed-in"; userId: string }
  | { type: "signed-out" };

export const initialAuthState: AuthState = { status: "loading", userId: null };

export function reduceAuth(state: AuthState, event: AuthEvent): AuthState {
  switch (event.type) {
    case "missing-config":
      return { status: "unconfigured", userId: null };
    case "configured":
      return event.userId
        ? { status: "signedIn", userId: event.userId }
        : { status: "signedOut", userId: null };
    case "signed-in":
      return { status: "signedIn", userId: event.userId };
    case "signed-out":
      return { status: "signedOut", userId: null };
    default:
      return state;
  }
}

export async function establishSession(
  provider: IdTokenProvider,
  nonce: { raw: string; hashed: string },
  exchange: (input: {
    provider: AuthProviderName;
    token: string;
    nonce: string;
  }) => Promise<{ userId: string }>,
): Promise<{ userId: string }> {
  const result = await provider.signIn({ rawNonce: nonce.raw, hashedNonce: nonce.hashed });
  const claim = idTokenNonce(result.idToken);
  if (!claim) {
    throw new Error("nonce-missing");
  }
  // Supabase hashes the raw nonce and compares it to this claim. A token that
  // carries some other nonce (the iOS SDK's own, for example) must not be sent.
  if (claim.toLowerCase() !== nonce.hashed.toLowerCase()) {
    throw new Error("nonce-mismatch");
  }
  return exchange({
    provider: provider.name,
    token: result.idToken,
    nonce: nonce.raw,
  });
}
