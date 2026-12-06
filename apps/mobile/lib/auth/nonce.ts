const base64Alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";

export function bytesToBase64(bytes: Uint8Array): string {
  let output = "";
  for (let index = 0; index < bytes.length; index += 3) {
    const a = bytes[index] ?? 0;
    const b = bytes[index + 1] ?? 0;
    const c = bytes[index + 2] ?? 0;
    const triple = (a << 16) | (b << 8) | c;
    output += base64Alphabet[(triple >> 18) & 63];
    output += base64Alphabet[(triple >> 12) & 63];
    output += index + 1 < bytes.length ? base64Alphabet[(triple >> 6) & 63] : "=";
    output += index + 2 < bytes.length ? base64Alphabet[triple & 63] : "=";
  }
  return output;
}

/** SHA-256 hex of the raw nonce string. Tests inject node:crypto; the app uses expo-crypto. */
export type NonceHasher = (raw: string) => Promise<string>;

export async function createNonce(
  randomBytes: Uint8Array,
  hash: NonceHasher,
): Promise<{ raw: string; hashed: string }> {
  const raw = bytesToBase64(randomBytes);
  return { raw, hashed: await hash(raw) };
}

export async function hashNonceWithExpo(raw: string): Promise<string> {
  const Crypto = await import("expo-crypto");
  return Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, raw, {
    encoding: Crypto.CryptoEncoding.HEX,
  });
}

/** The nonce claim, or null when the token has none or cannot be read. */
export function idTokenNonce(idToken: string): string | null {
  const payload = idToken.split(".")[1];
  if (!payload) {
    return null;
  }
  try {
    const json = JSON.parse(base64UrlToString(payload)) as { nonce?: unknown };
    return typeof json.nonce === "string" && json.nonce.length > 0 ? json.nonce : null;
  } catch {
    return null;
  }
}

export function idTokenHasNonce(idToken: string): boolean {
  return idTokenNonce(idToken) !== null;
}

function base64UrlToString(value: string): string {
  const padded = value.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(value.length / 4) * 4, "=");
  const bytes: number[] = [];
  for (let index = 0; index < padded.length; index += 4) {
    const n =
      (base64Alphabet.indexOf(padded[index] ?? "A") << 18) |
      (base64Alphabet.indexOf(padded[index + 1] ?? "A") << 12) |
      (base64Alphabet.indexOf(padded[index + 2] ?? "A") << 6) |
      base64Alphabet.indexOf(padded[index + 3] ?? "A");
    bytes.push((n >> 16) & 255, (n >> 8) & 255, n & 255);
  }
  const pad = padded.endsWith("==") ? 2 : padded.endsWith("=") ? 1 : 0;
  return new TextDecoder().decode(Uint8Array.from(bytes.slice(0, bytes.length - pad)));
}
