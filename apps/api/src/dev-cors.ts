// The browser build of the app (Expo web) runs on its own port, so every API
// call is cross-origin and needs CORS. A phone build does not. This is applied
// only by dev-server.ts; the Vercel function does not answer CORS.

const privateIpv4 = [
  /^127\./,
  /^10\./,
  /^192\.168\./,
  /^172\.(1[6-9]|2\d|3[01])\./,
];

export function isLocalOrigin(origin: string): boolean {
  let url: URL;
  try {
    url = new URL(origin);
  } catch {
    return false;
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    return false;
  }
  const host = url.hostname;
  const isIpv4 = /^\d{1,3}(\.\d{1,3}){3}$/.test(host);
  return (
    host === "localhost" ||
    host.endsWith(".localhost") ||
    host === "[::1]" ||
    (isIpv4 && privateIpv4.some((pattern) => pattern.test(host)))
  );
}
