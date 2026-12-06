import { describe, expect, it } from "vitest";

import { bytesToBase64, createNonce, idTokenHasNonce } from "./nonce";

function token(payload: object): string {
  const body = bytesToBase64(new TextEncoder().encode(JSON.stringify(payload)))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
  return `aaa.${body}.sig`;
}

describe("nonce", () => {
  it("hashes the raw nonce with sha-256", () => {
    const { raw, hashed } = createNonce(Uint8Array.from([1, 2, 3, 4]));
    expect(raw.length).toBeGreaterThan(0);
    expect(hashed).toMatch(/^[0-9a-f]{64}$/);
    expect(createNonce(Uint8Array.from([1, 2, 3, 4])).hashed).toBe(hashed);
  });

  it("detects a nonce claim in an id token", () => {
    expect(idTokenHasNonce(token({ nonce: "abc" }))).toBe(true);
    expect(idTokenHasNonce(token({ email: "a@b.c" }))).toBe(false);
    expect(idTokenHasNonce("not-a-token")).toBe(false);
  });
});
