import { modelRecipeSchema } from "./draft";

/**
 * Reads a recipe out of a page's own structured data (schema.org `Recipe` in
 * JSON-LD) instead of asking a model. Most recipe sites publish it for search
 * engines, and when they do it is better than anything a model can infer from
 * the rendered text: no cost, no latency, no invention. When it is missing,
 * incomplete, or not in Hebrew, the caller falls back to the model.
 */

export type ModelRecipe = ReturnType<typeof modelRecipeSchema.parse>;

const SCRIPT_OPEN = /<script\b/gi;
const SCRIPT_CLOSE = /<\/script>/gi;
const JSON_LD_TYPE = /\btype\s*=\s*["']?application\/ld\+json/i;

/**
 * The text of every <script type="application/ld+json"> block, found in one
 * forward pass. This was a single regular expression with two lazy gaps, and
 * a page of repeated "<script " with no ">" (or no "</script>") made it
 * rescan the rest of the page from each one, which is quadratic. Here an
 * opening is judged only by the text up to its own ">", the search resumes
 * after it, and a missing closer ends the scan.
 */
function jsonLdBodies(html: string): string[] {
  const bodies: string[] = [];
  SCRIPT_OPEN.lastIndex = 0;
  for (;;) {
    const open = SCRIPT_OPEN.exec(html);
    if (!open) {
      break;
    }
    const end = html.indexOf(">", open.index);
    if (end === -1) {
      break;
    }
    SCRIPT_OPEN.lastIndex = end + 1;
    if (!JSON_LD_TYPE.test(html.slice(open.index, end))) {
      continue;
    }
    SCRIPT_CLOSE.lastIndex = end + 1;
    const close = SCRIPT_CLOSE.exec(html);
    if (!close) {
      break;
    }
    bodies.push(html.slice(end + 1, close.index));
    SCRIPT_OPEN.lastIndex = close.index + close[0].length;
  }
  return bodies;
}

const HEBREW = /[֐-׿]/;

export function hasHebrew(value: string): boolean {
  return HEBREW.test(value);
}

/** Every JSON-LD node in the page, with `@graph` and arrays flattened. */
export function jsonLdNodes(html: string): Record<string, unknown>[] {
  const nodes: Record<string, unknown>[] = [];
  const pending: unknown[] = [];
  for (const raw of jsonLdBodies(html)) {
    const body = raw.trim();
    if (!body) {
      continue;
    }
    try {
      pending.push(JSON.parse(body));
    } catch {
      // A page with broken JSON-LD is read by the model instead.
    }
  }
  for (let guard = 0; pending.length > 0 && guard < 500; guard += 1) {
    const value = pending.pop();
    if (Array.isArray(value)) {
      pending.push(...value);
      continue;
    }
    if (value === null || typeof value !== "object") {
      continue;
    }
    const node = value as Record<string, unknown>;
    nodes.push(node);
    if (Array.isArray(node["@graph"])) {
      pending.push(...(node["@graph"] as unknown[]));
    }
  }
  return nodes;
}

function types(node: Record<string, unknown>): string[] {
  const value = node["@type"];
  const all = Array.isArray(value) ? value : [value];
  return all.filter((entry): entry is string => typeof entry === "string").map((entry) => entry.toLowerCase());
}

function text(value: unknown): string | null {
  if (typeof value === "string") {
    const trimmed = value.trim();
    return trimmed === "" ? null : trimmed;
  }
  if (typeof value === "number") {
    return String(value);
  }
  if (Array.isArray(value)) {
    for (const entry of value) {
      const found = text(entry);
      if (found !== null) {
        return found;
      }
    }
    return null;
  }
  if (value !== null && typeof value === "object") {
    const node = value as Record<string, unknown>;
    return text(node["text"] ?? node["name"] ?? node["@value"]);
  }
  return null;
}

function list(value: unknown): unknown[] {
  if (value === undefined || value === null) {
    return [];
  }
  return Array.isArray(value) ? value : [value];
}

/** An ISO-8601 duration as whole minutes. `PT1H30M` is 90. */
export function minutesFromDuration(value: unknown): number | null {
  const raw = text(value);
  if (raw === null) {
    return null;
  }
  const iso = /^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:\d+(?:\.\d+)?S)?)?$/i.exec(raw);
  if (iso) {
    const [, days, hours, minutes] = iso;
    const total =
      Number(days ?? 0) * 24 * 60 + Number(hours ?? 0) * 60 + Number(minutes ?? 0);
    return total > 0 ? total : null;
  }
  // Some sites publish a bare number of minutes.
  const bare = /^\d{1,4}$/.exec(raw);
  return bare ? Number(raw) : null;
}

/** `recipeYield` is "4", "4 מנות", or a list. Only a plain count is useful. */
export function servingsFromYield(value: unknown): number | null {
  const raw = text(value);
  if (raw === null) {
    return null;
  }
  const match = /\d{1,3}/.exec(raw);
  if (!match) {
    return null;
  }
  const count = Number(match[0]);
  return Number.isInteger(count) && count > 0 && count <= 100 ? count : null;
}

const FRACTIONS: Record<string, number> = {
  "½": 0.5,
  "⅓": 1 / 3,
  "⅔": 2 / 3,
  "¼": 0.25,
  "¾": 0.75,
  "⅛": 0.125,
};

const UNITS = [
  "כוסות",
  "כוס",
  "כפיות",
  "כפית",
  "כפות",
  "כף",
  "גרם",
  'ג"ר',
  "קילו",
  'ק"ג',
  'מ"ל',
  "ליטר",
  "חבילות",
  "חבילה",
  "שקיות",
  "שקית",
  "קופסאות",
  "קופסה",
  "יחידות",
  "יחידה",
  "צנצנת",
  "קורט",
  "קמצוץ",
];

function quantityFrom(token: string): number | null {
  if (FRACTIONS[token] !== undefined) {
    return FRACTIONS[token];
  }
  const mixed = /^(\d+)([½⅓⅔¼¾⅛])$/.exec(token);
  if (mixed?.[1] && mixed[2]) {
    return Number(mixed[1]) + (FRACTIONS[mixed[2]] ?? 0);
  }
  const ratio = /^(\d+)\/(\d+)$/.exec(token);
  if (ratio?.[1] && ratio[2] && Number(ratio[2]) !== 0) {
    return Number(ratio[1]) / Number(ratio[2]);
  }
  const plain = /^\d+(?:[.,]\d+)?$/.exec(token);
  return plain ? Number(token.replace(",", ".")) : null;
}

/**
 * `recipeIngredient` is one free-text line per ingredient ("2 כוסות קמח").
 * A leading number and a known unit are split off so the edit screen shows
 * them in their own fields; anything unrecognised stays in the name, which is
 * how the cook wrote it and never wrong.
 */
export function ingredientFromLine(line: string): ModelRecipe["ingredients"][number] | null {
  let rest = line.replace(/\s+/g, " ").trim();
  if (rest === "") {
    return null;
  }
  let note: string | null = null;
  const parenthetical = /\s*\(([^)]{1,60})\)\s*/.exec(rest);
  if (parenthetical?.[1]) {
    note = parenthetical[1].trim() || null;
    rest = rest.replace(parenthetical[0], " ").replace(/\s+/g, " ").trim();
  }
  let quantity: number | null = null;
  let unit: string | null = null;
  const [first, ...tail] = rest.split(" ");
  const parsed = first === undefined ? null : quantityFrom(first);
  if (parsed !== null) {
    quantity = parsed;
    rest = tail.join(" ").trim();
    const unitMatch = UNITS.find(
      (candidate) => rest === candidate || rest.startsWith(`${candidate} `),
    );
    if (unitMatch) {
      unit = unitMatch;
      rest = rest.slice(unitMatch.length).trim();
    }
  }
  rest = rest.replace(/^(?:של|מ)\s+/, "").trim();
  if (rest === "") {
    // "2 כוסות" with nothing else is not an ingredient we can name.
    return null;
  }
  return { quantity, unit, name: rest, note };
}

function stepsFrom(value: unknown): string[] {
  const steps: string[] = [];
  for (const entry of list(value)) {
    if (entry !== null && typeof entry === "object" && !Array.isArray(entry)) {
      const node = entry as Record<string, unknown>;
      if (types(node).includes("howtosection")) {
        steps.push(...stepsFrom(node["itemListElement"]));
        continue;
      }
    }
    const line = text(entry);
    if (line === null) {
      continue;
    }
    // A site that publishes one long block gets split on sentence ends, so the
    // cook can tick off steps.
    const parts = line.length > 400 ? line.split(/(?<=[.!?])\s+(?=[֐-׿A-Za-z])/) : [line];
    for (const part of parts) {
      const step = part.trim();
      if (step !== "") {
        steps.push(step);
      }
    }
  }
  return steps;
}

/**
 * The page's own recipe, or null when the page has none we can use. A recipe
 * that is not in Hebrew is also null: the cook's library is Hebrew, and the
 * model translates while it extracts. See the decision of 7.12.2026.
 */
export function recipeFromPage(html: string): ModelRecipe | null {
  const node = jsonLdNodes(html).find((candidate) => types(candidate).includes("recipe"));
  if (!node) {
    return null;
  }
  const title = text(node["name"]);
  const steps = stepsFrom(node["recipeInstructions"]);
  const ingredients = list(node["recipeIngredient"])
    .map((entry) => text(entry))
    .filter((line): line is string => line !== null)
    .map(ingredientFromLine)
    .filter((entry): entry is ModelRecipe["ingredients"][number] => entry !== null);
  if (title === null || steps.length === 0 || ingredients.length === 0) {
    return null;
  }
  if (!hasHebrew(title) || !steps.some(hasHebrew)) {
    return null;
  }
  const candidate = {
    title,
    servings: servingsFromYield(node["recipeYield"]),
    prepTimeMinutes: minutesFromDuration(node["prepTime"]),
    cookTimeMinutes: minutesFromDuration(node["cookTime"]),
    notes: null,
    tags: [],
    ingredients,
    steps,
  };
  const parsed = modelRecipeSchema.safeParse(candidate);
  return parsed.success ? parsed.data : null;
}
