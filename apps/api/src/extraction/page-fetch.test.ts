import { createServer } from "node:http";
import type { AddressInfo } from "node:net";

import { fetch as undiciFetch, type Dispatcher } from "undici";
import { describe, expect, it } from "vitest";

import { PAGE_MAX_HOPS, type PageFetchLimits } from "./limits";
import { createPinnedDispatcher, fetchRecipePage, PageFetchError, pinnedLookup } from "./page-fetch";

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

describe("pinning the connection to the validated address (DNS rebinding)", () => {
  /** A stand-in client that records what it was pinned to and whether it was torn down. */
  function spyDispatchers() {
    const made: { addresses: readonly string[]; destroyed: boolean; dispatcher: Dispatcher }[] = [];
    const createDispatcher = (addresses: readonly string[]): Dispatcher => {
      const entry = {
        addresses,
        destroyed: false,
        dispatcher: {
          destroy: async () => {
            entry.destroyed = true;
          },
        } as unknown as Dispatcher,
      };
      made.push(entry);
      return entry.dispatcher;
    };
    return { made, createDispatcher };
  }

  it("connects through a client pinned to the addresses it validated, and resolves the name once", async () => {
    const { made, createDispatcher } = spyDispatchers();
    const asked: string[] = [];
    const used: unknown[] = [];
    await fetchRecipePage({
      url: "https://example.com/recipe",
      limits,
      createDispatcher,
      lookup: async (hostname) => {
        asked.push(hostname);
        return [{ address: "93.184.216.34" }, { address: "2606:2800:220:1::1" }];
      },
      fetchImpl: async (_input, init) => {
        used.push((init as { dispatcher?: unknown }).dispatcher);
        return page("<h1>ok</h1>");
      },
    });
    expect(asked).toEqual(["example.com"]);
    expect(made).toHaveLength(1);
    expect(made[0]!.addresses).toEqual(["93.184.216.34", "2606:2800:220:1::1"]);
    expect(used).toEqual([made[0]!.dispatcher]);
    expect(made[0]!.destroyed).toBe(true);
  });

  it("never lets the connection see a second DNS answer: a name that turns private after the check still reaches only the checked address", async () => {
    const { made, createDispatcher } = spyDispatchers();
    let calls = 0;
    // The first answer is public and is what gets validated. A resolver that
    // would answer 127.0.0.1 the second time is never asked again, and the
    // client is pinned to the first answer.
    const rebinding = async () => {
      calls += 1;
      return calls === 1 ? [{ address: "93.184.216.34" }] : [{ address: "127.0.0.1" }];
    };
    await fetchRecipePage({
      url: "https://rebind.example/recipe",
      limits,
      createDispatcher,
      lookup: rebinding,
      fetchImpl: async () => page("<h1>ok</h1>"),
    });
    expect(calls).toBe(1);
    expect(made.map((entry) => entry.addresses)).toEqual([["93.184.216.34"]]);
  });

  it("pins every redirect hop to the addresses validated for that hop's own host", async () => {
    const { made, createDispatcher } = spyDispatchers();
    const seen: { url: string; dispatcher: unknown }[] = [];
    await fetchRecipePage({
      url: "https://short.example/s/1",
      limits,
      createDispatcher,
      lookup: async (hostname) => [
        { address: hostname === "short.example" ? "203.0.114.7" : "198.51.101.9" },
      ],
      fetchImpl: async (input, init) => {
        const url = String(input);
        seen.push({ url, dispatcher: (init as { dispatcher?: unknown }).dispatcher });
        return url.startsWith("https://short.example") ? redirect("https://long.example/recipe") : page("<h1>ok</h1>");
      },
    });
    expect(made.map((entry) => entry.addresses)).toEqual([["203.0.114.7"], ["198.51.101.9"]]);
    expect(seen.map((entry) => entry.url)).toEqual(["https://short.example/s/1", "https://long.example/recipe"]);
    expect(seen[0]!.dispatcher).toBe(made[0]!.dispatcher);
    expect(seen[1]!.dispatcher).toBe(made[1]!.dispatcher);
    expect(made.every((entry) => entry.destroyed)).toBe(true);
  });

  it("builds no client for an address it refuses, and tears the client down when the fetch fails", async () => {
    const refused = spyDispatchers();
    await reason(
      fetchRecipePage({
        url: "https://rebind.example/recipe",
        limits,
        createDispatcher: refused.createDispatcher,
        lookup: async () => [{ address: "::ffff:7f00:1" }],
        fetchImpl: async () => page("<h1>no</h1>"),
      }),
    );
    expect(refused.made).toHaveLength(0);

    const failing = spyDispatchers();
    const verdict = await reason(
      fetchRecipePage({
        url: "https://example.com/recipe",
        limits,
        createDispatcher: failing.createDispatcher,
        lookup: publicLookup,
        fetchImpl: async () => {
          throw new Error("ECONNRESET");
        },
      }),
    );
    expect(verdict).toBe("unreadable");
    expect(failing.made).toHaveLength(1);
    expect(failing.made[0]!.destroyed).toBe(true);
  });

  it("answers the connect-time lookup with only the validated addresses, in both of Node's calling styles", async () => {
    const lookup = pinnedLookup(["93.184.216.34", "2606:2800:220:1::1"]);
    const single = await new Promise<[string, number]>((resolve, reject) => {
      lookup("evil.example", {}, (error, address, family) =>
        error ? reject(error) : resolve([address as string, family as number]),
      );
    });
    expect(single).toEqual(["93.184.216.34", 4]);
    const all = await new Promise<unknown>((resolve, reject) => {
      (lookup as unknown as (h: string, o: object, cb: (e: Error | null, a: unknown) => void) => void)(
        "evil.example",
        { all: true },
        (error, answers) => (error ? reject(error) : resolve(answers)),
      );
    });
    expect(all).toEqual([
      { address: "93.184.216.34", family: 4 },
      { address: "2606:2800:220:1::1", family: 6 },
    ]);
  });

  it("really connects to the pinned address while keeping the original host name in the Host header", async () => {
    // A local server stands in for the validated address. The name below cannot
    // be resolved (.invalid is reserved), so the only way the request arrives
    // is through the pinned lookup, and the Host header must still say the name.
    const hosts: (string | undefined)[] = [];
    const server = createServer((request, response) => {
      hosts.push(request.headers.host);
      response.writeHead(200, { "content-type": "text/html" });
      response.end("<h1>pinned</h1>");
    });
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    const { port } = server.address() as AddressInfo;
    const dispatcher = createPinnedDispatcher(["127.0.0.1"]);
    try {
      const response = await undiciFetch("http://pinned-name.invalid:" + port + "/recipe", { dispatcher });
      expect(await response.text()).toBe("<h1>pinned</h1>");
      expect(hosts).toEqual(["pinned-name.invalid:" + port]);
    } finally {
      await dispatcher.destroy();
      await new Promise((resolve) => server.close(resolve));
    }
  });
});
