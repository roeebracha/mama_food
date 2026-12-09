import {
  checkWebAddress,
  resolvePublicAddresses,
  type AddressRefusal,
  type HostLookup,
} from "./page-address";
import { pageFetchLimitsFromEnv, type PageFetchLimits } from "./limits";

/**
 * Why a page could not be read. The cook sees one Hebrew sentence per reason
 * (see messages.ts); the detail stays in the log.
 */
export type PageFetchRefusal =
  | AddressRefusal
  | "too-many-hops"
  | "not-found"
  | "refused-by-site"
  | "not-a-page"
  | "too-large"
  | "unreadable";

export class PageFetchError extends Error {
  readonly reason: PageFetchRefusal;

  constructor(reason: PageFetchRefusal, cause?: unknown) {
    super(`page-fetch-${reason}`, cause === undefined ? undefined : { cause });
    this.name = "PageFetchError";
    this.reason = reason;
  }
}

const PAGE_TYPES = ["text/html", "application/xhtml+xml"];

/** A browser user agent gets a recipe site's real markup; a bare fetch often does not. */
const USER_AGENT =
  "Mozilla/5.0 (compatible; MamaRecipeBot/1.0; +https://example.invalid/mama-bot)";

function refusalFromStatus(status: number): PageFetchRefusal {
  if (status === 404 || status === 410) {
    return "not-found";
  }
  if (status === 401 || status === 403 || status === 429 || status === 451) {
    return "refused-by-site";
  }
  return "unreadable";
}

async function readCapped(response: Response, maxBytes: number): Promise<string> {
  const declared = Number(response.headers.get("content-length") ?? "");
  if (Number.isFinite(declared) && declared > maxBytes) {
    throw new PageFetchError("too-large");
  }
  const body = response.body;
  if (!body) {
    throw new PageFetchError("unreadable");
  }
  const reader = body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) {
        break;
      }
      total += value.byteLength;
      if (total > maxBytes) {
        throw new PageFetchError("too-large");
      }
      chunks.push(value);
    }
  } finally {
    await reader.cancel().catch(() => undefined);
  }
  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  // The page is turned into text for the model, so a wrong byte is not worth
  // a charset decoder. Pages that matter here are UTF-8.
  return new TextDecoder("utf-8", { fatal: false }).decode(bytes);
}

export type FetchedPage = { url: string; html: string };

/**
 * Fetches one page the cook shared, following redirects by hand so that every
 * hop is checked again. The signal, the byte cap and the hop cap are all here
 * because a page we did not write decides none of them.
 */
export async function fetchRecipePage(input: {
  url: string;
  limits?: PageFetchLimits;
  fetchImpl?: typeof fetch;
  lookup?: HostLookup;
  signal?: AbortSignal;
}): Promise<FetchedPage> {
  const limits = input.limits ?? pageFetchLimitsFromEnv();
  const call = input.fetchImpl ?? fetch;
  const signal = input.signal ?? AbortSignal.timeout(limits.timeoutMs);
  let target = input.url;

  for (let hop = 0; hop <= limits.maxHops; hop += 1) {
    const address = checkWebAddress(target);
    if (!address.ok) {
      throw new PageFetchError(address.reason);
    }
    const resolved = await resolvePublicAddresses(address.url, input.lookup);
    if (!resolved.ok) {
      throw new PageFetchError(resolved.reason);
    }
    let response: Response;
    try {
      response = await call(address.url, {
        method: "GET",
        redirect: "manual",
        signal,
        headers: {
          accept: PAGE_TYPES.join(", "),
          "accept-language": "he,en;q=0.8",
          "user-agent": USER_AGENT,
        },
      });
    } catch (error) {
      throw new PageFetchError("unreadable", error);
    }
    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get("location");
      await response.body?.cancel().catch(() => undefined);
      if (!location) {
        throw new PageFetchError("unreadable");
      }
      try {
        target = new URL(location, address.url).toString();
      } catch {
        throw new PageFetchError("not-web");
      }
      continue;
    }
    if (!response.ok) {
      await response.body?.cancel().catch(() => undefined);
      throw new PageFetchError(refusalFromStatus(response.status));
    }
    const type = (response.headers.get("content-type") ?? "").toLowerCase();
    if (!PAGE_TYPES.some((allowed) => type.includes(allowed))) {
      await response.body?.cancel().catch(() => undefined);
      throw new PageFetchError("not-a-page");
    }
    return { url: address.url.toString(), html: await readCapped(response, limits.maxBytes) };
  }
  throw new PageFetchError("too-many-hops");
}
