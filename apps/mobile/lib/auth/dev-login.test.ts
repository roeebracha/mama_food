import { describe, expect, it, vi } from "vitest";

import { isDevLoginEnabled, signInWithLocalDev } from "./dev-login";

describe("isDevLoginEnabled", () => {
  it("is off in a production build even for a local URL", () => {
    expect(isDevLoginEnabled({ dev: false, supabaseUrl: "http://127.0.0.1:54321" })).toBe(false);
    expect(isDevLoginEnabled({ dev: false, supabaseUrl: "http://localhost:54321" })).toBe(false);
    expect(isDevLoginEnabled({ dev: false, supabaseUrl: "http://192.168.1.20:54321" })).toBe(false);
  });

  it("is off in development when the URL is a hosted project", () => {
    expect(
      isDevLoginEnabled({ dev: true, supabaseUrl: "https://example.supabase.co" }),
    ).toBe(false);
  });

  it("is on in development for localhost, loopback, and a LAN address", () => {
    expect(isDevLoginEnabled({ dev: true, supabaseUrl: "http://localhost:54321" })).toBe(true);
    expect(isDevLoginEnabled({ dev: true, supabaseUrl: "http://127.0.0.1:54321" })).toBe(true);
    expect(isDevLoginEnabled({ dev: true, supabaseUrl: "http://[::1]:54321" })).toBe(true);
    expect(isDevLoginEnabled({ dev: true, supabaseUrl: "http://192.168.1.20:54321" })).toBe(true);
    expect(isDevLoginEnabled({ dev: true, supabaseUrl: "http://10.0.0.8:54321" })).toBe(true);
    expect(isDevLoginEnabled({ dev: true, supabaseUrl: "http://172.16.5.4:54321" })).toBe(true);
  });

  it("is off for a public address or a missing URL", () => {
    expect(isDevLoginEnabled({ dev: true, supabaseUrl: "http://8.8.8.8:54321" })).toBe(false);
    expect(isDevLoginEnabled({ dev: true, supabaseUrl: "http://172.32.0.1:54321" })).toBe(false);
    expect(isDevLoginEnabled({ dev: true, supabaseUrl: "" })).toBe(false);
    expect(isDevLoginEnabled({ dev: true, supabaseUrl: "not a url" })).toBe(false);
  });
});

describe("signInWithLocalDev", () => {
  it("does not call the auth client when the gate is closed", async () => {
    const signIn = vi.fn(async () => ({ error: null }));
    await expect(
      signInWithLocalDev({ dev: false, supabaseUrl: "http://127.0.0.1:54321" }, signIn),
    ).rejects.toThrow("dev-login-disabled");
    expect(signIn).not.toHaveBeenCalled();
  });
});
