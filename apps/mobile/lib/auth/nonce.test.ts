import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";

import { bytesToBase64, createNonce, idTokenHasNonce } from "./nonce";

function sha256Hex(raw: string): Promise<string> {
  return Promise.resolve(createHash("sha256").update(raw).digest("hex"));
}

function token(payload: object): string {
  const body = bytesToBase64(new TextEncoder().encode(JSON.stringify(payload)))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
  return `aaa.${body}.sig`;
}

describe("nonce", () => {
  it("hashes the raw nonce with sha-256 hex, which is what Supabase compares", async () => {
    const bytes = Uint8Array.from([1, 2, 3, 4]);
    const nonce = await createNonce(bytes, sha256Hex);
    expect(nonce.hashed).toBe(createHash("sha256").update(nonce.raw).digest("hex"));
    expect(nonce.hashed).toMatch(/^[0-9a-f]{64}$/);
    expect(await sha256Hex("abc")).toBe(
      "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad",
    );
  });

  it("detects a nonce claim in an id token", () => {
    expect(idTokenHasNonce(token({ nonce: "abc" }))).toBe(true);
    expect(idTokenHasNonce(token({ email: "a@b.c" }))).toBe(false);
    expect(idTokenHasNonce("not-a-token")).toBe(false);
  });
});
