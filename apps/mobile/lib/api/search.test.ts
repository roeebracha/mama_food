import { afterEach, describe, expect, it, vi } from "vitest";

import { ApiError } from "./library";
import { askMama, SEARCH_GENERIC_MESSAGE, SEARCH_UNAVAILABLE_MESSAGE, searchErrorMessage } from "./search";

const result = {
  answer: "יש לך שקשוקה.",
  savedRecipes: [{ recipeId: "r1", title: "שקשוקה", matchedIngredients: ["ביצים"], missingIngredients: [] }],
  webRecipes: [{ title: "פריטטה", url: "https://example.co.il/f", snippet: "" }],
};

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("askMama", () => {
  it("posts the question and the earlier turns with the user token, and reads the result", async () => {
    vi.stubEnv("EXPO_PUBLIC_API_URL", "https://api.example.test");
    const fetchImpl = vi.fn(async (_url: string, _init?: RequestInit) => new Response(JSON.stringify({ result })));
    const history = [
      { role: "cook" as const, text: "יש לי ביצים ובצל" },
      { role: "mama" as const, text: "נסו שקשוקה." },
    ];
    await expect(askMama("token-a", "ובלי בצל?", history, fetchImpl as typeof fetch)).resolves.toEqual(result);
    const [url, init] = fetchImpl.mock.calls[0] ?? [];
    expect(url).toBe("https://api.example.test/v1/search");
    expect(init?.method).toBe("POST");
    expect(init?.body).toBe(JSON.stringify({ query: "ובלי בצל?", history }));
    expect(new Headers(init?.headers).get("authorization")).toBe("Bearer token-a");
  });
});

describe("searchErrorMessage", () => {
  it("says Mama is not ready when the route is off or there is no API", () => {
    expect(searchErrorMessage(new ApiError(503, "search-unavailable"))).toBe(SEARCH_UNAVAILABLE_MESSAGE);
    expect(searchErrorMessage(new ApiError(0, "missing-api-url"))).toBe(SEARCH_UNAVAILABLE_MESSAGE);
  });

  it("shows the server's Hebrew sentence on a 502 and nothing else from the server", () => {
    expect(searchErrorMessage(new ApiError(502, "החיפוש לא הצליח הפעם. נסו שוב."))).toBe(
      "החיפוש לא הצליח הפעם. נסו שוב.",
    );
    expect(searchErrorMessage(new ApiError(502, "upstream timeout"))).toBe(SEARCH_GENERIC_MESSAGE);
    expect(searchErrorMessage(new Error("boom"))).toBe(SEARCH_GENERIC_MESSAGE);
  });
});
