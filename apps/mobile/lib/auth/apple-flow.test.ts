import { describe, expect, it, vi } from "vitest";

import { appleSignInEnabled, buildAppleIdTokenProvider } from "./apple-flow";

describe("apple sign-in gate", () => {
  it("is on only for iOS when the flag is the string true", () => {
    expect(appleSignInEnabled({ platform: "ios", enabled: "true" })).toBe(true);
    expect(appleSignInEnabled({ platform: "android", enabled: "true" })).toBe(false);
    expect(appleSignInEnabled({ platform: "ios", enabled: undefined })).toBe(false);
    expect(appleSignInEnabled({ platform: "ios", enabled: "" })).toBe(false);
    expect(appleSignInEnabled({ platform: "ios", enabled: "1" })).toBe(false);
  });

});

describe("apple id token provider", () => {
  it("passes the hashed nonce and treats cancel as a quiet error", async () => {
    const prompt = vi.fn(async () => "cancelled" as const);
    const provider = buildAppleIdTokenProvider(prompt);
    await expect(provider.signIn({ rawNonce: "raw", hashedNonce: "abc" })).rejects.toThrow(
      "apple-sign-in-cancelled",
    );
    expect(prompt).toHaveBeenCalledWith({ hashedNonce: "abc" });
    expect(provider.name).toBe("apple");
  });

  it("returns the identity token", async () => {
    const provider = buildAppleIdTokenProvider(async () => ({ idToken: "header.payload.sig" }));
    await expect(provider.signIn({ rawNonce: "raw", hashedNonce: "abc" })).resolves.toEqual({
      idToken: "header.payload.sig",
    });
  });
});
