export function ownedUploadPath(userId: string): string {
  return `users/${userId}/${crypto.randomUUID()}.jpg`;
}

/**
 * Signed URLs are minted from SUPABASE_URL. On a phone, 127.0.0.1 is the
 * phone. When publicOrigin is set, only the protocol and host change.
 * The path and the token query stay. An empty origin leaves the URL alone.
 */
export function publicStorageUrl(signedUrl: string, publicOrigin: string | undefined): string {
  const origin = publicOrigin?.trim() ?? "";
  if (!origin) {
    return signedUrl;
  }
  let signed: URL;
  let target: URL;
  try {
    signed = new URL(signedUrl);
    target = new URL(origin);
  } catch {
    return signedUrl;
  }
  if (target.protocol !== "http:" && target.protocol !== "https:") {
    return signedUrl;
  }
  if (signed.protocol !== "http:" && signed.protocol !== "https:") {
    return signedUrl;
  }
  signed.protocol = target.protocol;
  signed.host = target.host;
  return signed.toString();
}

export function pathBelongsToUser(userId: string, path: string): boolean {
  if (path.includes("..") || path.includes("\\") || path.startsWith("/")) {
    return false;
  }
  const parts = path.split("/");
  if (parts.length < 3 || parts[0] !== "users" || parts[1] !== userId) {
    return false;
  }
  return parts.slice(2).every((part) => part.length > 0);
}
