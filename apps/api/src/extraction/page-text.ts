/**
 * Turns a fetched page into the plain text the model reads. Deliberately
 * small: the output goes to a model, not to a parser, so a stray character
 * costs nothing, while an HTML parser would be a dependency and a new class of
 * bug. Everything a cook needs is in the text, and script and style blocks are
 * removed whole so their contents never reach the prompt.
 */

const DROPPED_BLOCKS = /<(script|style|noscript|svg|template|iframe)\b[^>]*>[\s\S]*?<\/\1>/gi;
const BREAKS = /<(br|\/p|\/div|\/li|\/tr|\/h[1-6]|\/section|\/article|\/td)\b[^>]*>/gi;
const TAGS = /<[^>]*>/g;
const COMMENTS = /<!--[\s\S]*?-->/g;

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
  const text = decodeEntities(
    html
      .replace(COMMENTS, " ")
      .replace(DROPPED_BLOCKS, " ")
      .replace(BREAKS, "\n")
      .replace(TAGS, " "),
  )
    .replace(/[ \t\u00a0]+/g, " ")
    .replace(/ ?\n ?/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  return text.length > maxChars ? text.slice(0, maxChars) : text;
}
