import { ApiError } from "@/lib/api/library";

import { accessTokenIsFresh, runWithSession } from "./api-session";
import { getSupabase } from "./client";
import { markSessionExpired } from "./sign-in-failure";

export async function currentAccessToken(nowSeconds = () => Math.floor(Date.now() / 1000)): Promise<string | null> {
  const client = getSupabase();
  if (!client) {
    return null;
  }
  const { data, error } = await client.auth.getSession();
  const session = data.session;
  if (error || !session) {
    return null;
  }
  if (accessTokenIsFresh(session.expires_at, nowSeconds())) {
    return session.access_token;
  }
  const refreshed = await client.auth.refreshSession();
  if (refreshed.error || !refreshed.data.session) {
    return null;
  }
  return refreshed.data.session.access_token;
}

export async function refreshAccessToken(): Promise<string | null> {
  const client = getSupabase();
  if (!client) {
    return null;
  }
  const { data, error } = await client.auth.refreshSession();
  if (error || !data.session) {
    return null;
  }
  return data.session.access_token;
}

export async function endExpiredSession(): Promise<void> {
  markSessionExpired();
  await getSupabase()?.auth.signOut();
}

/** API call with the current access token. A 401 refreshes once, then signs out. */
export function runWithLiveSession<T>(run: (token: string) => Promise<T>): Promise<T | null> {
  return runWithSession(run, {
    read: () => currentAccessToken(),
    refresh: refreshAccessToken,
    end: endExpiredSession,
    isUnauthorized: (error) => error instanceof ApiError && error.status === 401,
  });
}
