import { describe, expect, it, vi } from "vitest";

import { accessTokenIsFresh, runWithSession } from "./api-session";

describe("access token freshness", () => {
  it("treats a token inside the skew window as due for refresh", () => {
    expect(accessTokenIsFresh(1_000, 980)).toBe(false);
    expect(accessTokenIsFresh(1_000, 900)).toBe(true);
    expect(accessTokenIsFresh(undefined, 0)).toBe(true);
  });
});

describe("runWithSession", () => {
  const unauthorized = () => Object.assign(new Error("unauthorized"), { status: 401 });

  it("returns the call result when the token is accepted", async () => {
    const end = vi.fn(async () => undefined);
    const result = await runWithSession(async (token) => `ok:${token}`, {
      read: async () => "token-a",
      refresh: async () => "token-b",
      end,
      isUnauthorized: () => false,
    });
    expect(result).toBe("ok:token-a");
    expect(end).not.toHaveBeenCalled();
  });

  it("refreshes once after a 401 and then signs out if the new token is also rejected", async () => {
    const end = vi.fn(async () => undefined);
    const refresh = vi.fn(async () => "token-b");
    const seen: string[] = [];
    const result = await runWithSession(
      async (token) => {
        seen.push(token);
        throw unauthorized();
      },
      {
        read: async () => "token-a",
        refresh,
        end,
        isUnauthorized: (error) => error instanceof Error && error.message === "unauthorized",
      },
    );
    expect(result).toBeNull();
    expect(seen).toEqual(["token-a", "token-b"]);
    expect(refresh).toHaveBeenCalledOnce();
    expect(end).toHaveBeenCalledOnce();
  });

  it("signs out when there is no session to refresh", async () => {
    const end = vi.fn(async () => undefined);
    const run = vi.fn(async () => "nope");
    const result = await runWithSession(run, {
      read: async () => null,
      refresh: async () => null,
      end,
      isUnauthorized: () => false,
    });
    expect(result).toBeNull();
    expect(run).not.toHaveBeenCalled();
    expect(end).toHaveBeenCalledOnce();
  });

  it("retries with the refreshed token", async () => {
    const end = vi.fn(async () => undefined);
    const result = await runWithSession(
      async (token) => {
        if (token === "stale") {
          throw unauthorized();
        }
        return token;
      },
      {
        read: async () => "stale",
        refresh: async () => "fresh",
        end,
        isUnauthorized: (error) => error instanceof Error && error.message === "unauthorized",
      },
    );
    expect(result).toBe("fresh");
    expect(end).not.toHaveBeenCalled();
  });
});
