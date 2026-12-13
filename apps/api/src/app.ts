import {
  categorySchema,
  extractionJobStartSchema,
  recipeSchema,
  searchRequestSchema,
  starterCategories,
  type ExtractionJob,
  type Recipe,
  type SearchRequest,
  encodeSearchEvent,
  isTerminalSearchEvent,
  type SearchEvent,
  type SearchResult,
} from "@mama/shared";
import { Hono } from "hono";
import { z } from "zod";

import { extractionRateLimitFromEnv, type ExtractionRateLimit } from "./extraction/limits";
import { RATE_LIMIT_MESSAGE } from "./extraction/messages";
import { checkWebAddress } from "./extraction/page-address";
import { SEARCH_FAILED_MESSAGE } from "./search/messages";
import type { Caller, JobSource, LibraryStore } from "./store";
import { pathBelongsToUser } from "./uploads";

type Env = { Variables: { caller: Caller } };

const categoryName = z.object({
  name: z.string().trim().min(1),
});

export function assignServerIds(recipe: Recipe, existing: Recipe | null): Recipe {
  const now = new Date().toISOString();
  return recipeSchema.parse({
    ...recipe,
    id: existing?.id ?? crypto.randomUUID(),
    createdAt: existing?.createdAt ?? now,
    updatedAt: now,
    ingredients: recipe.ingredients.map((ingredient) => ({
      ...ingredient,
      id: crypto.randomUUID(),
    })),
    steps: recipe.steps.map((step) => ({ ...step, id: crypto.randomUUID() })),
    originalImages: recipe.originalImages.map((image) => ({
      ...image,
      id: crypto.randomUUID(),
    })),
  });
}

const MAX_LOGGED_ERROR_CHARS = 500;

/** What the search route logs about a failure: the name and the message, nothing else. */
export function errorSummary(error: unknown): { name: string; message: string } {
  const name = error instanceof Error ? error.name : typeof error;
  const message = error instanceof Error ? error.message : String(error);
  return { name, message: message.slice(0, MAX_LOGGED_ERROR_CHARS) };
}

export function createApp(
  store: LibraryStore,
  verify: (header: string | undefined) => Promise<Caller | null>,
  options?: {
    schedule?: (caller: Caller, job: ExtractionJob) => void;
    rateLimit?: ExtractionRateLimit;
    now?: () => Date;
    /** Absent when no search model is configured. The route then answers 503. */
    search?: (caller: Caller, request: SearchRequest) => Promise<SearchResult>;
    /** The streaming run behind /v1/search/stream. Absent with no search model: 503. */
    searchStream?: (caller: Caller, request: SearchRequest, signal: AbortSignal) => AsyncIterable<SearchEvent>;
    logError?: (message: string, error: unknown) => void;
  },
) {
  const rateLimit = options?.rateLimit ?? extractionRateLimitFromEnv();
  const now = options?.now ?? (() => new Date());
  const app = new Hono<Env>();

  app.use("*", async (c, next) => {
    const caller = await verify(c.req.header("authorization"));
    if (!caller) {
      return c.json({ error: "unauthorized" }, 401);
    }
    c.set("caller", caller);
    await next();
  });

  app.post("/v1/bootstrap", async (c) => {
    const categories = await store.bootstrap(c.get("caller"), starterCategories);
    return c.json({ categories });
  });

  app.get("/v1/categories", async (c) => {
    return c.json({ categories: await store.listCategories(c.get("caller")) });
  });

  app.post("/v1/categories", async (c) => {
    const parsed = categoryName.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) {
      return c.json({ error: "invalid-name" }, 400);
    }
    const created = await store.createCategory(c.get("caller"), parsed.data.name);
    if (created === "duplicate") {
      return c.json({ error: "duplicate-name" }, 409);
    }
    return c.json({ category: categorySchema.parse(created) }, 201);
  });

  app.patch("/v1/categories/:id", async (c) => {
    const parsed = categoryName.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) {
      return c.json({ error: "invalid-name" }, 400);
    }
    const result = await store.renameCategory(c.get("caller"), c.req.param("id"), parsed.data.name);
    if (result === "missing") {
      return c.json({ error: "not-found" }, 404);
    }
    if (result === "duplicate") {
      return c.json({ error: "duplicate-name" }, 409);
    }
    return c.json({ ok: true });
  });

  app.delete("/v1/categories/:id", async (c) => {
    const result = await store.deleteCategory(c.get("caller"), c.req.param("id"));
    if (result === "missing") {
      return c.json({ error: "not-found" }, 404);
    }
    if (result === "in-use") {
      return c.json({ error: "category-in-use" }, 409);
    }
    return c.json({ ok: true });
  });

  app.get("/v1/recipes", async (c) => {
    return c.json({ recipes: await store.listRecipes(c.get("caller")) });
  });

  app.get("/v1/recipes/:id", async (c) => {
    const recipe = await store.getRecipe(c.get("caller"), c.req.param("id"));
    if (!recipe) {
      return c.json({ error: "not-found" }, 404);
    }
    return c.json({ recipe });
  });

  app.post("/v1/recipes", async (c) => {
    const parsed = recipeSchema.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) {
      return c.json({ error: "invalid-recipe" }, 400);
    }
    const saved = await store.saveRecipe(c.get("caller"), assignServerIds(parsed.data, null));
    if (saved === "unknown-category") {
      return c.json({ error: "unknown-category" }, 400);
    }
    return c.json({ recipe: saved }, 201);
  });

  app.patch("/v1/recipes/:id", async (c) => {
    const parsed = recipeSchema.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) {
      return c.json({ error: "invalid-recipe" }, 400);
    }
    const existing = await store.getRecipe(c.get("caller"), c.req.param("id"));
    if (!existing) {
      return c.json({ error: "not-found" }, 404);
    }
    const saved = await store.saveRecipe(
      c.get("caller"),
      assignServerIds({ ...parsed.data, id: existing.id }, existing),
    );
    if (saved === "unknown-category") {
      return c.json({ error: "unknown-category" }, 400);
    }
    return c.json({ recipe: saved });
  });

  app.delete("/v1/recipes/:id", async (c) => {
    const removed = await store.deleteRecipe(c.get("caller"), c.req.param("id"));
    if (!removed) {
      return c.json({ error: "not-found" }, 404);
    }
    return c.json({ ok: true });
  });

  // One body per kind of source (extractionJobStartSchema), so a link never
  // arrives with a path and a photo never arrives with a URL (ADR-026). The
  // URL's shape is checked here, and the address rules that need no network
  // with it, so a link the server would refuse never becomes a job the cook
  // has to wait for. Whether the host resolves to a public address is decided
  // by the worker, at fetch time.
  app.post("/v1/extraction-jobs", async (c) => {
    const parsed = extractionJobStartSchema.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) {
      return c.json({ error: "invalid-job" }, 400);
    }
    const caller = c.get("caller");
    let source: JobSource;
    if (parsed.data.sourceType === "link") {
      const address = checkWebAddress(parsed.data.sourceUrl);
      if (!address.ok) {
        return c.json({ error: "invalid-link" }, 400);
      }
      // The normalized form is what we store, so the job and the saved recipe
      // hold the same address the server fetched.
      source = { sourceType: "link", sourceUrl: address.url.toString() };
    } else {
      const image = parsed.data.imageRefs[0];
      if (!image || !pathBelongsToUser(caller.userId, image.path)) {
        return c.json({ error: "invalid-job" }, 400);
      }
      source = {
        sourceType: parsed.data.sourceType,
        imageId: image.id,
        path: image.path,
      };
    }
    const since = new Date(now().getTime() - rateLimit.windowMs).toISOString();
    const recent = await store.countRecentJobs(caller, since);
    if (recent >= rateLimit.max) {
      return c.json({ error: RATE_LIMIT_MESSAGE }, 429);
    }
    const job = await store.startJob(caller, source);
    options?.schedule?.(caller, job);
    return c.json({ job }, 202);
  });

  app.get("/v1/extraction-jobs/:id", async (c) => {
    const job = await store.getJob(c.get("caller"), c.req.param("id"));
    if (!job) {
      return c.json({ error: "not-found" }, 404);
    }
    return c.json({ job });
  });

  app.post("/v1/search", async (c) => {
    const parsed = searchRequestSchema.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) {
      return c.json({ error: "invalid-query" }, 400);
    }
    const search = options?.search;
    if (!search) {
      return c.json({ error: "search-unavailable" }, 503);
    }
    try {
      return c.json({ result: await search(c.get("caller"), parsed.data) });
    } catch (error) {
      // The log gets the error's name and message only: no stack, no request
      // or response body a provider error may carry. The cook sees one Hebrew sentence.
      (options?.logError ?? console.error)("search agent failed", errorSummary(error));
      return c.json({ error: SEARCH_FAILED_MESSAGE }, 502);
    }
  });

  // ADR-029. Failures before the first byte are HTTP statuses (400, 503).
  // After it, a failure is an error event. Exactly one terminal event.
  app.post("/v1/search/stream", async (c) => {
    const parsed = searchRequestSchema.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) {
      return c.json({ error: "invalid-query" }, 400);
    }
    const searchStream = options?.searchStream;
    if (!searchStream) {
      return c.json({ error: "search-unavailable" }, 503);
    }
    const caller = c.get("caller");
    const abort = new AbortController();
    c.req.raw.signal?.addEventListener("abort", () => abort.abort(), { once: true });
    const encoder = new TextEncoder();
    const body = new ReadableStream<Uint8Array>({
      async start(controller) {
        let ended = false;
        try {
          for await (const event of searchStream(caller, parsed.data, abort.signal)) {
            if (ended || abort.signal.aborted) {
              break;
            }
            controller.enqueue(encoder.encode(encodeSearchEvent(event)));
            ended = isTerminalSearchEvent(event);
          }
        } catch (error) {
          (options?.logError ?? console.error)("search stream failed", errorSummary(error));
        }
        if (!ended && !abort.signal.aborted) {
          controller.enqueue(
            encoder.encode(encodeSearchEvent({ type: "error", message: SEARCH_FAILED_MESSAGE, retryable: true })),
          );
        }
        controller.close();
      },
      cancel() {
        abort.abort();
      },
    });
    return new Response(body, {
      status: 200,
      headers: {
        "content-type": "text/event-stream; charset=utf-8",
        "cache-control": "no-cache, no-transform",
        "x-accel-buffering": "no",
      },
    });
  });

  app.post("/v1/uploads", async (c) => {
    const upload = await store.createUpload(c.get("caller"));
    return c.json(upload, 201);
  });

  app.get("/v1/images", async (c) => {
    const path = c.req.query("path") ?? "";
    const signedUrl = await store.signRead(c.get("caller"), path);
    if (signedUrl === "forbidden") {
      return c.json({ error: "forbidden" }, 403);
    }
    return c.json({ signedUrl });
  });

  app.delete("/v1/account", async (c) => {
    await store.deleteAccount(c.get("caller"));
    return c.json({ ok: true });
  });

  return app;
}
