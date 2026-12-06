import { appleAuthConfigured, createAppleIdTokenProvider } from "@/lib/auth/apple";
import { getSupabase, supabasePublicConfig } from "@/lib/auth/client";
import { signInWithLocalDev } from "@/lib/auth/dev-login";
import { createGoogleIdTokenProvider, googleAuthConfigured, newNonce } from "@/lib/auth/google";
import {
  establishSession,
  initialAuthState,
  reduceAuth,
  type AuthState,
  type IdTokenProvider,
} from "@/lib/auth/session";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createContext, useContext, useEffect, useMemo, useReducer, type ReactNode } from "react";

type AuthContextValue = AuthState & {
  signIn: () => Promise<void>;
  signInApple: () => Promise<void>;
  signInDev: () => Promise<void>;
  signOut: () => Promise<void>;
};

async function exchangeIdToken(
  supabase: SupabaseClient,
  provider: IdTokenProvider,
): Promise<void> {
  const nonce = await newNonce();
  await establishSession(provider, nonce, async (input) => {
    const { data, error } = await supabase.auth.signInWithIdToken({
      provider: input.provider,
      token: input.token,
      nonce: input.nonce,
    });
    if (error || !data.user) {
      throw error ?? new Error("sign-in-failed");
    }
    return { userId: data.user.id };
  });
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(reduceAuth, initialAuthState);

  useEffect(() => {
    const supabase = getSupabase();
    if (!supabase || !supabasePublicConfig()) {
      dispatch({ type: "missing-config" });
      return;
    }
    let active = true;
    void supabase.auth.getSession().then(({ data }) => {
      if (!active) {
        return;
      }
      dispatch({ type: "configured", userId: data.session?.user.id ?? null });
    });
    const { data } = supabase.auth.onAuthStateChange((_event, session) => {
      dispatch(
        session
          ? { type: "signed-in", userId: session.user.id }
          : { type: "signed-out" },
      );
    });
    return () => {
      active = false;
      data.subscription.unsubscribe();
    };
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      ...state,
      signIn: async () => {
        const supabase = getSupabase();
        if (!supabase || !googleAuthConfigured()) {
          throw new Error("missing-google-config");
        }
        await exchangeIdToken(supabase, createGoogleIdTokenProvider());
      },
      signInApple: async () => {
        const supabase = getSupabase();
        if (!supabase || !appleAuthConfigured()) {
          throw new Error("missing-apple-config");
        }
        await exchangeIdToken(supabase, createAppleIdTokenProvider());
      },
      signInDev: async () => {
        const supabase = getSupabase();
        if (!supabase) {
          throw new Error("dev-login-disabled");
        }
        await signInWithLocalDev(
          { dev: __DEV__, supabaseUrl: process.env.EXPO_PUBLIC_SUPABASE_URL },
          (credentials) => supabase.auth.signInWithPassword(credentials),
        );
      },
      signOut: async () => {
        const supabase = getSupabase();
        await supabase?.auth.signOut();
      },
    }),
    [state],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const value = useContext(AuthContext);
  if (!value) {
    throw new Error("useAuth must be used inside AuthProvider");
  }
  return value;
}
