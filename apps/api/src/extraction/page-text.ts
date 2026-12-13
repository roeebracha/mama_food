/**
 * Turns a fetched page into the plain text the model reads. Deliberately
 * small: the output goes to a model, not to a parser, so a stray character
 * costs nothing, while an HTML parser would be a dependency and a new class of
 * bug. Everything a cook needs is in the text, and script and style blocks are
 * removed whole so their contents never reach the prompt.
 *
 * The page is not ours, so the scan is a single linear pass. It used to be a
 * chain of regular expressions (a lazy "<script ...>...<\/script>" and
 * "<[^>]*>"), and a page of a few hundred kilobytes of unclosed "<script" or
 * "<!--" made each one rescan the rest of the page from every opening, which
 * is quadratic. Here every position is visited a bounded number of times: a
 * closer that is not found once is not searched for again, and a "<" with no
 * ">" after it ends the scan, because nothing after it can match either.
 */

/** The block elements whose contents are dropped with their tags. */
const DROPPED_BLOCKS = new Set(["script", "style", "noscript", "svg", "template", "iframe"]);
/** Closing tags that end a line of text. "br" is the only opening tag that does. */
const BREAKING_CLOSERS = new Set(["p", "div", "li", "tr", "section", "article", "td"]);
const HEADING = /^h[1-6]$/;
const TAG_NAME = /\/?[a-z][a-z0-9]*/iy;

/** Hard stop for what one page may feed the scan, whatever the caller's byte cap says. */
export const MAX_HTML_CHARS = 8 * 1024 * 1024;

function tagName(html: string, from: number): { closing: boolean; name: string } | null {
  TAG_NAME.lastIndex = from;
  const match = TAG_NAME.exec(html);
  if (!match) {
    return null;
  }
  const closing = match[0].startsWith("/");
  return { closing, name: (closing ? match[0].slice(1) : match[0]).toLowerCase() };
}

/** The index just past "</name>" at or after "from", matched without regard to case, or -1. */
function endOfBlock(html: string, name: string, from: number): number {
  const closer = "</" + name + ">";
  for (let at = html.indexOf("</", from); at !== -1; at = html.indexOf("</", at + 2)) {
    if (html.slice(at, at + closer.length).toLowerCase() === closer) {
      return at + closer.length;
    }
  }
  return -1;
}

/** The page's text with every tag replaced by a space, or a newline where the tag ends a line. */
function stripMarkup(input: string): string {
  const html = input.length > MAX_HTML_CHARS ? input.slice(0, MAX_HTML_CHARS) : input;
  const out: string[] = [];
  const unclosed = new Set<string>();
  // Set once a search for "-->" has failed: nothing later in the page can
  // close a comment either, so later "<!--" are not searched again. Without
  // this, "<!--a>" repeated made every opener rescan the rest of the page.
  let noCommentEnd = false;
  let at = 0;
  while (at < html.length) {
    const open = html.indexOf("<", at);
    if (open === -1) {
      out.push(html.slice(at));
      break;
    }
    out.push(html.slice(at, open));

    if (!noCommentEnd && html.startsWith("<!--", open)) {
      const end = html.indexOf("-->", open + 4);
      if (end !== -1) {
        out.push(" ");
        at = end + 3;
        continue;
      }
      // An unclosed comment is read as an ordinary tag, as before.
      noCommentEnd = true;
    }

    const close = html.indexOf(">", open + 1);
    if (close === -1) {
      out.push(html.slice(open)); // no ">" anywhere after this, so no tag after it either
      break;
    }

    const tag = tagName(html, open + 1);
    if (tag && !tag.closing && DROPPED_BLOCKS.has(tag.name) && !unclosed.has(tag.name)) {
      const end = endOfBlock(html, tag.name, close + 1);
      if (end !== -1) {
        out.push(" ");
        at = end;
        continue;
      }
      unclosed.add(tag.name); // no closer after this one means none after a later one
    }
    const breaks =
      tag !== null &&
      (tag.closing ? BREAKING_CLOSERS.has(tag.name) || HEADING.test(tag.name) : tag.name === "br");
    out.push(breaks ? "\n" : " ");
    at = close + 1;
  }
  return out.join("");
}

const NAMED_ENTITIES: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
  rlm: "",
  lrm: "",
  hellip: "…",
  mdash: "—",
  ndash: "–",
  frac12: "½",
  frac14: "¼",
  frac34: "¾",
  deg: "°",
};

export function decodeEntities(value: string): string {
  return value.replace(/&(#x?[0-9a-f]+|[a-z][a-z0-9]*);/gi, (match, body: string) => {
    if (body.startsWith("#")) {
      const code = body.startsWith("#x") || body.startsWith("#X")
        ? Number.parseInt(body.slice(2), 16)
        : Number.parseInt(body.slice(1), 10);
      return Number.isInteger(code) && code > 0 && code <= 0x10ffff
        ? String.fromCodePoint(code)
        : match;
    }
    return NAMED_ENTITIES[body.toLowerCase()] ?? match;
  });
}

export function textFromHtml(html: string, maxChars: number): string {
  const text = decodeEntities(stripMarkup(html))
    .replace(/[ \t\u00a0]+/g, " ")
    .replace(/ ?\n ?/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  return text.length > maxChars ? text.slice(0, maxChars) : text;
}
