import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// `verify` is the production auth check in production.ts. It is not exported.
// These requests are the only way it runs: createProductionApp passes it to the
// app, and the middleware calls it with the Authorization header.

const { getUser, callers, createClient } = vi.hoisted(() => ({
  getUser: vi.fn(),
  callers: [] as { userId: string; jwt: string }[],
  createClient: vi.fn(),
}));

vi.mock("@supabase/supabase-js", () => ({
  createClient: (...args: unknown[]) => createClient(...args),
}));

vi.mock("./supabase-store", () => ({
  createServiceRoleDeleter: () => async () => undefined,
  readRecipeImage: async () => null,
  createSupabaseStore: () => ({
    listRecipes: async (caller: { userId: string; jwt: string }) => {
      callers.push(caller);
      return [];
    },
  }),
}));

import { createProductionApp } from "./production";

const envKeys = ["SUPABASE_URL", "SUPABASE_ANON_KEY", "SUPABASE_SERVICE_ROLE_KEY"] as const;

describe("production verify", () => {
  const previous: Partial<Record<(typeof envKeys)[number], string | undefined>> = {};

  beforeEach(() => {
    callers.length = 0;
    getUser.mockReset();
    createClient.mockReset();
    createClient.mockImplementation(() => ({ auth: { getUser } }));
    for (const key of envKeys) {
      previous[key] = process.env[key];
    }
    process.env.SUPABASE_URL = "http://127.0.0.1:54321";
    process.env.SUPABASE_ANON_KEY = "anon-test";
    delete process.env.SUPABASE_SERVICE_ROLE_KEY;
  });

  afterEach(() => {
    for (const key of envKeys) {
      const value = previous[key];
      if (value === undefined) {
        delete process.env[key];
      } else {
        process.env[key] = value;
      }
    }
  });

  it("returns the Supabase user for a valid bearer token", async () => {
    getUser.mockResolvedValue({ data: { user: { id: "user-a" } }, error: null });
    const app = createProductionApp();
    const response = await app.request("/v1/recipes", {
      headers: { authorization: "Bearer good-token" },
    });

    expect(response.status).toBe(200);
    expect(createClient).toHaveBeenCalledWith("http://127.0.0.1:54321", "anon-test", {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    expect(getUser).toHaveBeenCalledWith("good-token");
    expect(callers).toEqual([{ userId: "user-a", jwt: "good-token" }]);
  });

  it("rejects an expired or otherwise invalid token", async () => {
    getUser.mockResolvedValue({
      data: { user: null },
      error: { message: "jwt expired" },
    });
    const app = createProductionApp();
    const response = await app.request("/v1/recipes", {
      headers: { authorization: "Bearer expired-token" },
    });

    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({ error: "unauthorized" });
    expect(getUser).toHaveBeenCalledWith("expired-token");
    expect(callers).toEqual([]);
  });

  it("rejects a token that getUser reports as invalid even when a user id is present", async () => {
    getUser.mockResolvedValue({
      data: { user: { id: "user-a" } },
      error: { message: "jwt expired" },
    });
    const app = createProductionApp();
    const response = await app.request("/v1/recipes", {
      headers: { authorization: "Bearer expired-token" },
    });

    expect(response.status).toBe(401);
    expect(callers).toEqual([]);
  });

  it("rejects a header that does not start with 'Bearer '", async () => {
    getUser.mockResolvedValue({ data: { user: { id: "user-a" } }, error: null });
    const app = createProductionApp();
    const headers = ["good-token", "bearer good-token", "Basic good-token", "Bearertoken", "Bearer "];

    for (const authorization of headers) {
      const response = await app.request("/v1/recipes", { headers: { authorization } });
      expect(response.status, authorization).toBe(401);
      expect(await response.json()).toEqual({ error: "unauthorized" });
    }

    expect(getUser).not.toHaveBeenCalled();
    expect(createClient).not.toHaveBeenCalled();
    expect(callers).toEqual([]);
  });

  it("rejects a missing authorization header on every route", async () => {
    getUser.mockResolvedValue({ data: { user: { id: "user-a" } }, error: null });
    const app = createProductionApp();
    const routes = [
      ["POST", "/v1/bootstrap"],
      ["GET", "/v1/categories"],
      ["POST", "/v1/categories"],
      ["PATCH", "/v1/categories/some-id"],
      ["DELETE", "/v1/categories/some-id"],
      ["GET", "/v1/recipes"],
      ["POST", "/v1/recipes"],
      ["GET", "/v1/recipes/some-id"],
      ["PATCH", "/v1/recipes/some-id"],
      ["DELETE", "/v1/recipes/some-id"],
      ["POST", "/v1/extraction-jobs"],
      ["GET", "/v1/extraction-jobs/some-id"],
      ["POST", "/v1/uploads"],
      ["GET", "/v1/images"],
      ["DELETE", "/v1/account"],
    ] as const;

    for (const [method, path] of routes) {
      const response = await app.request(path, { method });
      expect(response.status, `${method} ${path}`).toBe(401);
    }

    expect(getUser).not.toHaveBeenCalled();
    expect(createClient).not.toHaveBeenCalled();
    expect(callers).toEqual([]);
  });

  it("rejects a bearer token when the Supabase env is missing", async () => {
    delete process.env.SUPABASE_URL;
    delete process.env.SUPABASE_ANON_KEY;
    const app = createProductionApp();
    const response = await app.request("/v1/recipes", {
      headers: { authorization: "Bearer good-token" },
    });

    expect(response.status).toBe(401);
    expect(getUser).not.toHaveBeenCalled();
    expect(createClient).not.toHaveBeenCalled();
  });
});
