/** Access token still valid for an API call, with a small clock skew. */
export function accessTokenIsFresh(
  expiresAt: number | undefined,
  nowSeconds: number,
  skewSeconds = 30,
): boolean {
  if (expiresAt === undefined) {
    return true;
  }
  return expiresAt - nowSeconds > skewSeconds;
}

export async function runWithSession<T>(
  run: (token: string) => Promise<T>,
  deps: {
    read: () => Promise<string | null>;
    refresh: () => Promise<string | null>;
    end: () => Promise<void>;
    isUnauthorized: (error: unknown) => boolean;
  },
): Promise<T | null> {
  const token = await deps.read();
  if (!token) {
    await deps.end();
    return null;
  }
  try {
    return await run(token);
  } catch (error) {
    if (!deps.isUnauthorized(error)) {
      throw error;
    }
  }
  const next = await deps.refresh();
  if (!next) {
    await deps.end();
    return null;
  }
  try {
    return await run(next);
  } catch (error) {
    if (deps.isUnauthorized(error)) {
      await deps.end();
      return null;
    }
    throw error;
  }
}
