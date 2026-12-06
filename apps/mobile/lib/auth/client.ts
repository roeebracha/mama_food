import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import * as SecureStore from "expo-secure-store";
import { AppState, Platform } from "react-native";

import { bindAuthAutoRefresh } from "./auto-refresh";
import { joinSecureValue, splitSecureValue, surplusChunkIndexes } from "./storage";

export function supabasePublicConfig(): { url: string; anonKey: string } | null {
  const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anonKey) {
    return null;
  }
  return { url, anonKey };
}

const memory = new Map<string, string>();

const authStorage = {
  async getItem(key: string): Promise<string | null> {
    if (Platform.OS === "web") {
      return globalThis.localStorage?.getItem(key) ?? memory.get(key) ?? null;
    }
    const count = await SecureStore.getItemAsync(`${key}.n`);
    if (!count) {
      return SecureStore.getItemAsync(key);
    }
    const parts: string[] = [];
    for (let index = 0; index < Number(count); index += 1) {
      parts.push((await SecureStore.getItemAsync(`${key}.${index}`)) ?? "");
    }
    return joinSecureValue(parts);
  },
  async setItem(key: string, value: string): Promise<void> {
    if (Platform.OS === "web") {
      if (globalThis.localStorage) {
        globalThis.localStorage.setItem(key, value);
      } else {
        memory.set(key, value);
      }
      return;
    }
    const previous = Number((await SecureStore.getItemAsync(`${key}.n`)) ?? "0");
    const parts = splitSecureValue(value);
    await SecureStore.setItemAsync(`${key}.n`, String(parts.length));
    await Promise.all(parts.map((part, index) => SecureStore.setItemAsync(`${key}.${index}`, part)));
    await Promise.all(
      surplusChunkIndexes(previous, parts.length).map((index) =>
        SecureStore.deleteItemAsync(`${key}.${index}`),
      ),
    );
  },
  async removeItem(key: string): Promise<void> {
    if (Platform.OS === "web") {
      globalThis.localStorage?.removeItem(key);
      memory.delete(key);
      return;
    }
    const count = Number((await SecureStore.getItemAsync(`${key}.n`)) ?? "0");
    await SecureStore.deleteItemAsync(`${key}.n`);
    await SecureStore.deleteItemAsync(key);
    await Promise.all(
      Array.from({ length: count }, (_, index) => SecureStore.deleteItemAsync(`${key}.${index}`)),
    );
  },
};

let client: SupabaseClient | null = null;

export function getSupabase(): SupabaseClient | null {
  const config = supabasePublicConfig();
  if (!config) {
    return null;
  }
  if (!client) {
    client = createClient(config.url, config.anonKey, {
      auth: {
        storage: authStorage,
        autoRefreshToken: true,
        persistSession: true,
        detectSessionInUrl: false,
      },
    });
    bindAuthAutoRefresh(AppState, client.auth);
  }
  return client;
}
