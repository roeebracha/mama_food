import { describe, expect, it, vi } from "vitest";

import { bytesToBase64 } from "./nonce";
import { establishSession, initialAuthState, reduceAuth, type IdTokenProvider } from "./session";

function token(payload: object): string {
  const body = bytesToBase64(new TextEncoder().encode(JSON.stringify(payload)))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
  return `aaa.${body}.sig`;
}

describe("reduceAuth", () => {
  it("moves from loading to signed out, then signed in, then signed out", () => {
    const loaded = reduceAuth(initialAuthState, { type: "configured", userId: null });
    expect(loaded.status).toBe("signedOut");
    const signedIn = reduceAuth(loaded, { type: "signed-in", userId: "user-1" });
    expect(signedIn).toEqual({ status: "signedIn", userId: "user-1" });
    expect(reduceAuth(signedIn, { type: "signed-out" })).toEqual({
      status: "signedOut",
      userId: null,
    });
  });

  it("stays unconfigured when the public env is missing", () => {
    expect(reduceAuth(initialAuthState, { type: "missing-config" }).status).toBe("unconfigured");
  });
});

describe("establishSession", () => {
  it("sends the raw nonce only when the id token carries a nonce claim", async () => {
    const provider: IdTokenProvider = {
      name: "google",
      signIn: vi.fn(async () => ({ idToken: token({ nonce: "hashed" }) })),
    };
    const exchange = vi.fn(async () => ({ userId: "user-1" }));
    await establishSession(provider, { raw: "raw-nonce", hashed: "hashed" }, exchange);
    expect(provider.signIn).toHaveBeenCalledWith({ rawNonce: "raw-nonce", hashedNonce: "hashed" });
    expect(exchange).toHaveBeenCalledWith({
      provider: "google",
      token: expect.any(String),
      nonce: "raw-nonce",
    });
  });

  it("fails when Google did not embed a nonce", async () => {
    const provider: IdTokenProvider = {
      name: "google",
      signIn: vi.fn(async () => ({ idToken: token({ email: "a@b.c" }) })),
    };
    const exchange = vi.fn(async () => ({ userId: "user-1" }));
    await expect(
      establishSession(provider, { raw: "raw-nonce", hashed: "hashed" }, exchange),
    ).rejects.toThrow("nonce-missing");
    expect(exchange).not.toHaveBeenCalled();
  });

  it("fails when the token nonce is not the hash we gave the provider", async () => {
    const provider: IdTokenProvider = {
      name: "google",
      signIn: vi.fn(async () => ({ idToken: token({ nonce: "sdk-invented" }) })),
    };
    const exchange = vi.fn(async () => ({ userId: "user-1" }));
    await expect(
      establishSession(provider, { raw: "raw-nonce", hashed: "hashed" }, exchange),
    ).rejects.toThrow("nonce-mismatch");
    expect(exchange).not.toHaveBeenCalled();
  });
});
