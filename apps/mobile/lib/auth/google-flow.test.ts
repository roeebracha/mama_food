import { describe, expect, it, vi } from "vitest";

import {
  buildGoogleIdTokenProvider,
  googleClientIdFor,
  googleClientsConfigured,
  googleRedirectUri,
  reversedGoogleScheme,
} from "./google-flow";

const ios = "123456-abcdef.apps.googleusercontent.com";
const android = "987654-zzzz.apps.googleusercontent.com";
const web = "111111-web.apps.googleusercontent.com";

describe("google client selection", () => {
  const env = { iosClientId: ios, androidClientId: android, webClientId: web };

  it("uses the platform client, which is the ID token audience", () => {
    expect(googleClientIdFor("ios", env)).toBe(ios);
    expect(googleClientIdFor("android", env)).toBe(android);
    expect(googleClientIdFor("web", env)).toBe(web);
  });

  it("stays unconfigured when that platform's client id is missing or not a Google id", () => {
    expect(googleClientsConfigured("ios", { ...env, iosClientId: "" })).toBe(false);
    expect(googleClientsConfigured("android", { webClientId: web })).toBe(false);
    expect(googleClientIdFor("ios", { iosClientId: "not-a-google-client" })).toBeNull();
    expect(reversedGoogleScheme("123.456.apps.googleusercontent.com")).toBeNull();
  });

  it("builds the installed-app redirect from the reversed client id", () => {
    expect(reversedGoogleScheme(ios)).toBe("com.googleusercontent.apps.123456-abcdef");
    expect(googleRedirectUri(ios)).toBe(
      "com.googleusercontent.apps.123456-abcdef:/oauth2redirect",
    );
    expect(() => googleRedirectUri("nope")).toThrow("google-client-id");
  });
});

describe("google id token provider", () => {
  it("sends the hashed nonce and refuses a cancelled prompt", async () => {
    const prompt = vi.fn(async () => "cancelled" as const);
    const provider = buildGoogleIdTokenProvider({
      platform: "ios",
      env: { iosClientId: ios },
      prompt,
    });
    await expect(
      provider.signIn({ rawNonce: "raw", hashedNonce: "abc123" }),
    ).rejects.toThrow("google-sign-in-cancelled");
    expect(prompt).toHaveBeenCalledWith({
      clientId: ios,
      redirectUri: "com.googleusercontent.apps.123456-abcdef:/oauth2redirect",
      hashedNonce: "abc123",
    });
  });

  it("returns the id token from the prompt", async () => {
    const provider = buildGoogleIdTokenProvider({
      platform: "android",
      env: { androidClientId: android },
      prompt: async () => ({ idToken: "header.payload.sig" }),
    });
    await expect(provider.signIn({ rawNonce: "raw", hashedNonce: "abc" })).resolves.toEqual({
      idToken: "header.payload.sig",
    });
  });
});
