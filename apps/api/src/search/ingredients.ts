import type { Recipe, SavedRecipeMatch } from "@mama/shared";

const FINAL_LETTERS: Record<string, string> = { ך: "כ", ם: "מ", ן: "נ", ף: "פ", ץ: "צ" };

/**
 * A crude Hebrew stem, applied the same way to both sides of a comparison.
 * It only has to make "ביצה" meet "ביצים" and "עגבניה" meet "עגבניות". It is
 * not a morphological analyzer, and it never cuts a word below two letters.
 */
function stem(token: string): string {
  let word = token;
  for (const suffix of ["ימ", "ות"]) {
    if (word.length - suffix.length >= 2 && word.endsWith(suffix)) {
      word = word.slice(0, -suffix.length);
      break;
    }
  }
  for (const suffix of ["ה", "י"]) {
    if (word.length - suffix.length >= 3 && word.endsWith(suffix)) {
      word = word.slice(0, -suffix.length);
    }
  }
  return word;
}

/**
 * Names a cook writes for the same thing, rewritten before tokens are cut.
 * Only spellings the stem cannot meet. Keep it short: every entry is a guess
 * about how Israeli cooks write, and a wrong one adds false matches.
 */
const ALIASES: readonly [RegExp, string][] = [
  // An abbreviation: the gershayim would split it into "תפו" and "א".
  [/תפו["״']?א/g, "תפוח אדמה"],
  [/גמב(ה|ות)/g, "פלפל אדום"],
  [/פטרוסיליה/g, "פטרוזיליה"],
  [/ריחן/g, "בזיליקום"],
];

/** Words of an ingredient name, without niqqud, final letters, or punctuation. */
export function ingredientTokens(name: string): string[] {
  const named = ALIASES.reduce((text, [pattern, canonical]) => text.replace(pattern, canonical), name);
  return named
    .replace(/[֑-ׇ]/g, "")
    .replace(/[ךםןףץ]/g, (letter) => FINAL_LETTERS[letter] ?? letter)
    // Full spelling doubles a yod or vav: "עגבנייה" is "עגבניה".
    .replace(/(י|ו)\1+/g, "$1")
    .toLocaleLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter((token) => token.length > 0)
    .map(stem);
}

/**
 * A query matches an ingredient when the words of one are all words of the
 * other. Whole words, so "שמן" matches "שמן זית" and not "שמנת", and the
 * cook's "עגבניות שרי" still meets a recipe's plain "עגבניות". The cost: "פלפל
 * אדום" meets a recipe's bare "פלפל". The model reads the recipe before it
 * promises anything.
 */
function matches(query: readonly string[], ingredient: readonly string[]): boolean {
  const within = (part: readonly string[], whole: readonly string[]) =>
    part.length > 0 && part.every((token) => whole.includes(token));
  return within(query, ingredient) || within(ingredient, query);
}

/** Assumed to be in every kitchen. Compared as the whole name, so "פלפל אדום" is not a staple. */
const PANTRY_STAPLES = ["מלח", "פלפל", "פלפל שחור", "מים", "שמן", "סוכר"].map((name) =>
  ingredientTokens(name).join(" "),
);

function isStaple(tokens: readonly string[]): boolean {
  return PANTRY_STAPLES.includes(tokens.join(" "));
}

export const MAX_SAVED_MATCHES = 8;

/**
 * Saved recipes that use at least one of the cook's ingredients, fewest
 * missing first. Deterministic on purpose: the model chooses what to pass in
 * and how to explain it, and the code decides what matched.
 */
export function matchSavedRecipes(
  recipes: readonly Recipe[],
  have: readonly string[],
  options: { maxMissing?: number; limit?: number } = {},
): SavedRecipeMatch[] {
  const queries = have.map(ingredientTokens).filter((tokens) => tokens.length > 0);
  const limit = options.limit ?? MAX_SAVED_MATCHES;
  return recipes
    .map((recipe) => {
      const matched: string[] = [];
      const missing: string[] = [];
      for (const ingredient of recipe.ingredients) {
        const tokens = ingredientTokens(ingredient.name);
        if (queries.some((query) => matches(query, tokens))) {
          matched.push(ingredient.name);
        } else if (!isStaple(tokens)) {
          missing.push(ingredient.name);
        }
      }
      return {
        recipeId: recipe.id,
        title: recipe.title,
        matchedIngredients: matched,
        missingIngredients: missing,
      };
    })
    .filter((match) => match.matchedIngredients.length > 0)
    .filter((match) =>
      options.maxMissing === undefined ? true : match.missingIngredients.length <= options.maxMissing,
    )
    .sort(
      (left, right) =>
        left.missingIngredients.length - right.missingIngredients.length ||
        right.matchedIngredients.length - left.matchedIngredients.length ||
        left.title.localeCompare(right.title, "he"),
    )
    .slice(0, limit);
}

/** One-letter prefixes Hebrew glues to a word: "העוגה", "ושקשוקה", "לעוגה". */
const PREFIX_LETTERS = new Set(["ה", "ו", "ב", "ל", "מ", "ש", "כ"]);

/**
 * The forms a title word may take. On top of the stem it drops one prefix
 * letter and a construct-state "ת" ("עוגת" is "עוגה"), only from words of four
 * letters or more, so short words stay whole.
 */
function titleForms(token: string): string[] {
  const forms = new Set([token]);
  for (const form of [...forms]) {
    if (form.length >= 4 && PREFIX_LETTERS.has(form[0] ?? "")) {
      forms.add(form.slice(1));
    }
  }
  for (const form of [...forms]) {
    if (form.length >= 4 && form.endsWith("ת")) {
      forms.add(form.slice(0, -1));
    }
  }
  return [...forms];
}

function titleWordMatches(query: string, title: readonly string[][]): boolean {
  const wanted = titleForms(query);
  return title.some((forms) => forms.some((form) => wanted.includes(form)));
}

export const MAX_NAME_MATCHES = 5;

/** Words of a question, not of a dish. Compared after `ingredientTokens`. */
const NAME_STOPWORDS = new Set(
  ["של", "שלי", "שלנו", "עם", "בלי", "את", "איך", "מה", "מכינים", "מתכון", "המתכון"].flatMap(ingredientTokens),
);

/**
 * Saved recipes whose title shares words with what the cook called it ("העוגה
 * של סבתא", "שקשוקה"). Most shared words first. The model then opens one by
 * id to read it. Loose on purpose: a wrong candidate costs one tool call, a
 * missed one makes Mama say the cook never saved it.
 */
export function findRecipesByName(
  recipes: readonly Recipe[],
  name: string,
  limit: number = MAX_NAME_MATCHES,
): { recipeId: string; title: string }[] {
  const query = ingredientTokens(name).filter((token) => token.length >= 2 && !NAME_STOPWORDS.has(token));
  if (query.length === 0) {
    return [];
  }
  return recipes
    .map((recipe) => {
      const title = ingredientTokens(recipe.title).map(titleForms);
      return { recipe, score: query.filter((token) => titleWordMatches(token, title)).length };
    })
    .filter(({ score }) => score > 0)
    .sort(
      (left, right) => right.score - left.score || left.recipe.title.localeCompare(right.recipe.title, "he"),
    )
    .slice(0, limit)
    .map(({ recipe }) => ({ recipeId: recipe.id, title: recipe.title }));
}
