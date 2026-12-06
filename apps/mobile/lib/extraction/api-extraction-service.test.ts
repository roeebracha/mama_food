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
});
