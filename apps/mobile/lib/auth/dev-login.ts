const LOCAL_DEV_EMAIL = "dev@mama.local";
const LOCAL_DEV_PASSWORD = "mama-local";

export function isDevLoginEnabled(input: {
  dev: boolean;
  supabaseUrl: string | null | undefined;
}): boolean {
  if (!input.dev || !input.supabaseUrl) {
    return false;
  }
  let hostname: string;
  try {
    hostname = new URL(input.supabaseUrl).hostname;
  } catch {
    return false;
  }
  return isLocalHostname(hostname);
}

// A private LAN host counts as local so `pnpm dev:phone` can show the button.
// Production still passes dev: false, so that URL has no working path there.

function isLocalHostname(hostname: string): boolean {
  const host = hostname.replace(/^\[|\]$/g, "").toLowerCase();
  if (host === "localhost" || host === "127.0.0.1" || host === "::1") {
    return true;
  }
  const parts = host.split(".");
  if (parts.length !== 4 || parts.some((part) => !/^\d+$/.test(part))) {
    return false;
  }
  const a = Number(parts[0]);
  const b = Number(parts[1]);
  if (a === 10 || (a === 192 && b === 168)) {
    return true;
  }
  return a === 172 && b >= 16 && b <= 31;
}

export async function signInWithLocalDev(
  input: { dev: boolean; supabaseUrl: string | null | undefined },
  signIn: (credentials: { email: string; password: string }) => Promise<{ error: { message: string } | null }>,
): Promise<void> {
  if (!isDevLoginEnabled(input)) {
    throw new Error("dev-login-disabled");
  }
  const { error } = await signIn({ email: LOCAL_DEV_EMAIL, password: LOCAL_DEV_PASSWORD });
  if (error) {
    throw new Error("dev-login-failed");
  }
}
