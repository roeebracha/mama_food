import { describe, expect, it, vi } from "vitest";

import { createApiExtractionService } from "./api-extraction-service";

const now = "2026-12-06T08:00:00.000Z";
const job = {
  id: "11111111-1111-4111-8111-111111111111",
  status: "queued",
  sourceType: "photo",
  imageRefs: [{ id: "img", path: "users/user-a/note.jpg" }],
  result: null,
  error: null,
  createdAt: now,
  updatedAt: now,
};

describe("api extraction service", () => {
  it("posts the image path and reads the job back", async () => {
    vi.stubEnv("EXPO_PUBLIC_API_URL", "https://api.example.test");
    const fetchImpl = vi.fn(async (url: string, init?: RequestInit) => {
      expect(init?.headers).toMatchObject({ authorization: "Bearer token-a" });
      if (String(url).endsWith("/v1/extraction-jobs")) {
        return new Response(JSON.stringify({ job }), { status: 202 });
      }
      return new Response(JSON.stringify({ job: { ...job, status: "done", result: null } }), { status: 200 });
    });
    vi.stubGlobal("fetch", fetchImpl);
    const service = createApiExtractionService(async () => "token-a");
    const started = await service.start({
      sourceType: "photo",
      imageRefs: [{ id: "img", path: "users/user-a/note.jpg" }],
    });
    expect(started.status).toBe("queued");
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it("posts a link job as the page address alone", async () => {
    vi.stubEnv("EXPO_PUBLIC_API_URL", "https://api.example.test");
    const linkJob = { ...job, sourceType: "link", imageRefs: [], sourceUrl: "https://example.com/r" };
    const bodies: unknown[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (_url: string, init?: RequestInit) => {
        bodies.push(JSON.parse(String(init?.body)));
        return new Response(JSON.stringify({ job: linkJob }), { status: 202 });
      }),
    );
    const service = createApiExtractionService(async () => "token-a");
    const started = await service.start({ sourceType: "link", sourceUrl: "https://example.com/r" });
    expect(bodies).toEqual([{ sourceType: "link", sourceUrl: "https://example.com/r" }]);
    expect(started.sourceUrl).toBe("https://example.com/r");
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it("keeps the API's error code on a refused link", async () => {
    vi.stubEnv("EXPO_PUBLIC_API_URL", "https://api.example.test");
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(JSON.stringify({ error: "invalid-link" }), { status: 400 })),
    );
    const service = createApiExtractionService(async () => "token-a");
    await expect(
      service.start({ sourceType: "link", sourceUrl: "http://192.168.1.1/r" }),
    ).rejects.toMatchObject({ status: 400, message: "invalid-link" });
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it("refreshes once on 401 and signs out when the new token is rejected", async () => {
    vi.stubEnv("EXPO_PUBLIC_API_URL", "https://api.example.test");
    const tokens: string[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (_url: string, init?: RequestInit) => {
        const header = new Headers(init?.headers).get("authorization") ?? "";
        tokens.push(header);
        return new Response(JSON.stringify({ error: "unauthorized" }), { status: 401 });
      }),
    );
    const end = vi.fn(async () => undefined);
    const service = createApiExtractionService(async () => "stale", {
      refresh: async () => "fresh",
      end,
    });
    await expect(
      service.start({
        sourceType: "photo",
        imageRefs: [{ id: "img", path: "users/user-a/note.jpg" }],
      }),
    ).rejects.toThrow("signed-out");
    expect(tokens).toEqual(["Bearer stale", "Bearer fresh"]);
    expect(end).toHaveBeenCalledOnce();
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });
});
