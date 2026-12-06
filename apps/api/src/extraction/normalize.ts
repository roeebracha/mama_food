const WORD_AMOUNTS: Record<string, number> = {
  "שלושת רבעי": 0.75,
  "שני שליש": 2 / 3,
  חצי: 0.5,
  רבע: 0.25,
  שליש: 1 / 3,
};

const GLYPH_AMOUNTS: Record<string, number> = {
  "½": 0.5,
  "¼": 0.25,
  "¾": 0.75,
  "⅓": 1 / 3,
  "⅔": 2 / 3,
};

/** Keys are unitKey() of the alias. Values are the singular form the review screen shows. */
const UNIT_BY_KEY: Record<string, string> = {
  g: "גרם",
  gr: "גרם",
  gram: "גרם",
  grams: "גרם",
  גר: "גרם",
  גרם: "גרם",
  גרמים: "גרם",
  kg: "קילוגרם",
  קג: "קילוגרם",
  קילו: "קילוגרם",
  קילוגרם: "קילוגרם",
  ml: "מיליליטר",
  מל: "מיליליטר",
  מיליליטר: "מיליליטר",
  cc: "מיליליטר",
  l: "ליטר",
  liter: "ליטר",
  litre: "ליטר",
  ליטר: "ליטר",
  ליטרים: "ליטר",
  tsp: "כפית",
  teaspoon: "כפית",
  teaspoons: "כפית",
  כפית: "כפית",
  כפיות: "כפית",
  tbsp: "כף",
  tablespoon: "כף",
  tablespoons: "כף",
  כף: "כף",
  כפות: "כף",
  cup: "כוס",
  cups: "כוס",
  כוס: "כוס",
  כוסות: "כוס",
  unit: "יחידה",
  units: "יחידה",
  pcs: "יחידה",
  pc: "יחידה",
  יח: "יחידה",
  יחידה: "יחידה",
  יחידות: "יחידה",
};

function tidy(value: number): number {
  return Math.round(value * 1000) / 1000;
}

function unitKey(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/["'״׳`]/g, "")
    .replace(/\./g, "")
    .replace(/\s+/g, "");
}

export function canonicalUnit(value: string): string | null {
  const trimmed = value.trim();
  if (!trimmed) {
    return null;
  }
  return UNIT_BY_KEY[unitKey(trimmed)] ?? trimmed;
}

function knownUnit(value: string): string | null {
  const trimmed = value.trim();
  if (!trimmed) {
    return null;
  }
  return UNIT_BY_KEY[unitKey(trimmed)] ?? null;
}

function asRecord(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return null;
  }
  return value as Record<string, unknown>;
}

function readQuantity(text: string): { quantity: number; rest: string } | null {
  const trimmed = text.trim();
  const word = trimmed.match(/^(שלושת רבעי|שני שליש|חצי|רבע|שליש)(?:\s+(.*))?$/);
  if (word) {
    const kind = word[1];
    const quantity = kind ? WORD_AMOUNTS[kind] : undefined;
    if (quantity === undefined) {
      return null;
    }
    return { quantity: tidy(quantity), rest: (word[2] ?? "").trim() };
  }
  const mixed = trimmed.match(/^(\d+)\s+(\d+)\s*\/\s*(\d+)(?:\s+(.*))?$/);
  if (mixed?.[1] && mixed[2] && mixed[3]) {
    const denominator = Number(mixed[3]);
    if (denominator === 0) {
      return null;
    }
    return {
      quantity: tidy(Number(mixed[1]) + Number(mixed[2]) / denominator),
      rest: (mixed[4] ?? "").trim(),
    };
  }
  const fraction = trimmed.match(/^(\d+)\s*\/\s*(\d+)(?:\s+(.*))?$/);
  if (fraction?.[1] && fraction[2]) {
    const denominator = Number(fraction[2]);
    if (denominator === 0) {
      return null;
    }
    return { quantity: tidy(Number(fraction[1]) / denominator), rest: (fraction[3] ?? "").trim() };
  }
  const glyph = trimmed.match(/^(?:(\d+)\s*)?([½¼¾⅓⅔])(?:\s+(.*))?$/);
  if (glyph?.[2]) {
    const part = GLYPH_AMOUNTS[glyph[2]];
    if (part === undefined) {
      return null;
    }
    const whole = glyph[1] ? Number(glyph[1]) : 0;
    return { quantity: tidy(whole + part), rest: (glyph[3] ?? "").trim() };
  }
  const decimal = trimmed.match(/^(\d+(?:[.,]\d+)?)(?:\s+(.*))?$/);
  if (decimal?.[1]) {
    const quantity = Number(decimal[1].replace(",", "."));
    if (!Number.isFinite(quantity) || quantity < 0) {
      return null;
    }
    return { quantity: tidy(quantity), rest: (decimal[2] ?? "").trim() };
  }
  return null;
}

function coerceQuantity(value: unknown): number | null {
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0) {
    return null;
  }
  return tidy(value);
}

/** Whole minutes or servings. A range such as 4-6 becomes null so the cook fills it in. */
function coerceWhole(value: unknown): number | null {
  if (value == null || value === "") {
    return null;
  }
  if (typeof value === "number") {
    if (!Number.isFinite(value) || value < 0) {
      return null;
    }
    return Math.round(value);
  }
  if (typeof value !== "string") {
    return null;
  }
  const trimmed = value.trim();
  if (!trimmed || trimmed.includes("-") || trimmed.includes("–") || trimmed.includes("/")) {
    return null;
  }
  const match = trimmed.match(/^(\d+(?:[.,]\d+)?)/);
  const digits = match?.[1];
  if (!digits) {
    return null;
  }
  const parsed = Number(digits.replace(",", "."));
  if (!Number.isFinite(parsed) || parsed < 0) {
    return null;
  }
  return Math.round(parsed);
}

function normalizeNote(value: unknown): string | null {
  if (typeof value !== "string") {
    return null;
  }
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function normalizeTags(value: unknown): string[] {
  const parts = Array.isArray(value) ? value : typeof value === "string" ? value.split(",") : [];
  const tags: string[] = [];
  for (const part of parts) {
    if (typeof part !== "string") {
      continue;
    }
    const trimmed = part.trim();
    if (trimmed && !tags.includes(trimmed)) {
      tags.push(trimmed);
    }
  }
  return tags;
}

function normalizeIngredient(value: unknown): unknown {
  const row = asRecord(value);
  if (!row) {
    return value;
  }
  let quantity = row.quantity;
  let unit = row.unit;
  let note = row.note;
  if (typeof quantity === "string") {
    const read = readQuantity(quantity);
    if (read) {
      quantity = read.quantity;
      const fromRest = knownUnit(read.rest);
      if (fromRest && (typeof unit !== "string" || unit.trim() === "")) {
        unit = fromRest;
      }
    } else {
      const words = quantity.trim();
      if (words && (typeof note !== "string" || note.trim() === "")) {
        note = words;
      }
      quantity = null;
    }
  } else {
    quantity = coerceQuantity(quantity);
  }
  return {
    ...row,
    quantity,
    unit: typeof unit === "string" ? canonicalUnit(unit) : null,
    name: typeof row.name === "string" ? row.name.trim() : row.name,
    note: normalizeNote(note),
  };
}

function normalizeSteps(value: unknown): unknown {
  if (typeof value === "string") {
    return value
      .split(/\n+/)
      .map((line) => line.trim())
      .filter((line) => line.length > 0);
  }
  if (!Array.isArray(value)) {
    return value;
  }
  const rows: { order: number; text: string }[] = [];
  value.forEach((item, index) => {
    if (typeof item === "string") {
      const text = item.trim();
      if (text) {
        rows.push({ order: index, text });
      }
      return;
    }
    const record = asRecord(item);
    if (!record || typeof record.text !== "string") {
      return;
    }
    const text = record.text.trim();
    if (!text) {
      return;
    }
    const order = typeof record.order === "number" ? record.order : index;
    rows.push({ order, text });
  });
  rows.sort((left, right) => left.order - right.order);
  return rows.map((row) => row.text);
}

/**
 * The model is asked to return numbers and singular units. This applies the
 * same rules when it returns "חצי", "כפיות", or "1/2" instead, then the zod
 * schema still accepts or rejects the object.
 */
export function normalizeModelOutput(output: unknown): unknown {
  const record = asRecord(output);
  if (!record) {
    return output;
  }
  return {
    ...record,
    title: typeof record.title === "string" ? record.title.trim() : record.title,
    servings: coerceWhole(record.servings),
    prepTimeMinutes: coerceWhole(record.prepTimeMinutes),
    cookTimeMinutes: coerceWhole(record.cookTimeMinutes),
    notes: normalizeNote(record.notes),
    tags: normalizeTags(record.tags),
    ingredients: Array.isArray(record.ingredients)
      ? record.ingredients.map(normalizeIngredient)
      : record.ingredients == null
        ? []
        : record.ingredients,
    steps: normalizeSteps(record.steps),
  };
}
