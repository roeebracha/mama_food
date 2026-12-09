import { describe, expect, it } from "vitest";

import { PAGE_MAX_HOPS, type PageFetchLimits } from "./limits";
import { fetchRecipePage, PageFetchError } from "./page-fetch";

const limits: PageFetchLimits = {
  timeoutMs: 1_000,
  maxBytes: 1_000,
  maxChars: 500,
  maxHops: PAGE_MAX_HOPS,
};

const publicLookup = async () => [{ address: "93.184.216.34" }];

function page(html: string, headers: Record<string, string> = {}): Response {
  return new Response(html, {
    status: 200,
    headers: { "content-type": "text/html; charset=utf-8", ...headers },
  });
}

function redirect(to: string, status = 302): Response {
  return new Response(null, { status, headers: { location: to } });
}

async function reason(run: Promise<unknown>): Promise<string> {
  try {
    await run;
  } catch (error) {
    return error instanceof PageFetchError ? error.reason : `other: ${String(error)}`;
  }
  return "no-error";
}

describe("fetchRecipePage", () => {
  it("returns the page and the address it finally read", async () => {
    const result = await fetchRecipePage({
      url: "https://example.com/recipe",
      limits,
      lookup: publicLookup,
      fetchImpl: async () => page("<h1>שקשוקה</h1>"),
    });
    expect(result.url).toBe("https://example.com/recipe");
    expect(result.html).toContain("שקשוקה");
  });

  it("follows a redirect, including a relative one", async () => {
    const seen: string[] = [];
    const result = await fetchRecipePage({
      url: "https://example.com/share/1",
      limits,
      lookup: publicLookup,
      fetchImpl: async (input) => {
        const url = String(input);
        seen.push(url);
        return url.endsWith("/share/1") ? redirect("/recipe/2") : page("<h1>עוגה</h1>");
      },
    });
    expect(seen).toEqual(["https://example.com/share/1", "https://example.com/recipe/2"]);
    expect(result.url).toBe("https://example.com/recipe/2");
  });

  it("checks the address again on every hop, so a redirect cannot reach a private one", async () => {
    const verdict = await reason(
      fetchRecipePage({
        url: "https://example.com/share/1",
        limits,
        lookup: publicLookup,
        fetchImpl: async (input) =>
          String(input).endsWith("/share/1")
            ? redirect("http://169.254.169.254/latest/meta-data/")
            : page("<h1>private</h1>"),
      }),
    );
    expect(verdict).toBe("host-not-public");
  });

  it("checks DNS again on every hop", async () => {
    const verdict = await reason(
      fetchRecipePage({
        url: "https://example.com/share/1",
        limits,
        lookup: async (hostname) =>
          hostname === "example.com" ? [{ address: "93.184.216.34" }] : [{ address: "10.0.0.5" }],
        fetchImpl: async (input) =>
          String(input).endsWith("/share/1")
            ? redirect("https://inside.example/recipe")
            : page("<h1>private</h1>"),
      }),
    );
    expect(verdict).toBe("host-not-public");
  });

  it("stops after too many hops", async () => {
    let hops = 0;
    const verdict = await reason(
      fetchRecipePage({
        url: "https://example.com/1",
        limits,
        lookup: publicLookup,
        fetchImpl: async () => {
          hops += 1;
          return redirect(`https://example.com/${hops + 1}`);
        },
      }),
    );
    expect(verdict).toBe("too-many-hops");
    expect(hops).toBe(limits.maxHops + 1);
  });

  it("tells a missing page apart from a site that refuses us", async () => {
    const statuses: [number, string][] = [
      [404, "not-found"],
      [410, "not-found"],
      [403, "refused-by-site"],
      [429, "refused-by-site"],
      [500, "unreadable"],
    ];
    for (const [status, expected] of statuses) {
      const verdict = await reason(
        fetchRecipePage({
          url: "https://example.com/recipe",
          limits,
          lookup: publicLookup,
          fetchImpl: async () => new Response("no", { status }),
        }),
      );
      expect(verdict, String(status)).toBe(expected);
    }
  });

  it("reads only a page, not a download", async () => {
    const verdict = await reason(
      fetchRecipePage({
        url: "https://example.com/recipe.pdf",
        limits,
        lookup: publicLookup,
        fetchImpl: async () =>
          new Response("%PDF", { status: 200, headers: { "content-type": "application/pdf" } }),
      }),
    );
    expect(verdict).toBe("not-a-page");
  });

  it("refuses a page that declares more bytes than the cap", async () => {
    const verdict = await reason(
      fetchRecipePage({
        url: "https://example.com/recipe",
        limits,
        lookup: publicLookup,
        fetchImpl: async () => page("<h1>ok</h1>", { "content-length": "9000" }),
      }),
    );
    expect(verdict).toBe("too-large");
  });

  it("refuses a page that keeps sending past the cap without declaring it", async () => {
    const verdict = await reason(
      fetchRecipePage({
        url: "https://example.com/recipe",
        limits,
        lookup: publicLookup,
        fetchImpl: async () =>
          new Response(
            new ReadableStream<Uint8Array>({
              pull(controller) {
                controller.enqueue(new Uint8Array(400));
              },
            }),
            { status: 200, headers: { "content-type": "text/html" } },
          ),
      }),
    );
    expect(verdict).toBe("too-large");
  });

  it("does not fetch an address it would refuse, and reports a network failure as unreadable", async () => {
    let called = false;
    const blocked = await reason(
      fetchRecipePage({
        url: "http://localhost/admin",
        limits,
        lookup: publicLookup,
        fetchImpl: async () => {
          called = true;
          return page("<h1>no</h1>");
        },
      }),
    );
    expect(blocked).toBe("host-not-public");
    expect(called).toBe(false);

    const broken = await reason(
      fetchRecipePage({
        url: "https://example.com/recipe",
        limits,
        lookup: publicLookup,
        fetchImpl: async () => {
          throw new Error("ECONNRESET");
        },
      }),
    );
    expect(broken).toBe("unreadable");
  });
});
