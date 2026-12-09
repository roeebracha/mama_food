import { describe, expect, it } from "vitest";

import {
  ingredientFromLine,
  jsonLdNodes,
  minutesFromDuration,
  recipeFromPage,
  servingsFromYield,
} from "./page-recipe";

function pageWith(jsonLd: unknown, extra = ""): string {
  return [
    "<!doctype html><html lang=\"he\"><head>",
    `<script type="application/ld+json">${JSON.stringify(jsonLd)}</script>`,
    "</head><body>",
    extra,
    "</body></html>",
  ].join("");
}

const shakshuka = {
  "@context": "https://schema.org",
  "@type": "Recipe",
  name: "שקשוקה של סבתא",
  recipeYield: "4 מנות",
  prepTime: "PT10M",
  cookTime: "PT25M",
  recipeIngredient: ["4 ביצים", "2 כוסות רסק עגבניות", "1 כף פפריקה (מתוקה)", "מלח לפי הטעם"],
  recipeInstructions: [
    { "@type": "HowToStep", text: "מחממים שמן במחבת." },
    { "@type": "HowToStep", text: "מוסיפים את הרסק ומבשלים." },
    { "@type": "HowToStep", text: "שוברים את הביצים לתוך הרוטב." },
  ],
};

describe("jsonLdNodes", () => {
  it("finds nodes in a bare object, an array, and a @graph", () => {
    const html = [
      pageWith(shakshuka),
      pageWith([{ "@type": "WebSite", name: "אתר" }]),
      pageWith({ "@graph": [{ "@type": "BreadcrumbList" }, { "@type": "Person", name: "רועי" }] }),
    ].join("");
    const names = jsonLdNodes(html).map((node) => node["@type"]);
    expect(names).toContain("Recipe");
    expect(names).toContain("Person");
    expect(names).toContain("BreadcrumbList");
  });

  it("ignores a block that is not valid JSON", () => {
    expect(jsonLdNodes('<script type="application/ld+json">{ oops </script>')).toEqual([]);
  });
});

describe("minutesFromDuration and servingsFromYield", () => {
  it("reads an ISO duration as whole minutes", () => {
    expect(minutesFromDuration("PT1H30M")).toBe(90);
    expect(minutesFromDuration("PT45M")).toBe(45);
    expect(minutesFromDuration("P1DT2H")).toBe(26 * 60);
    expect(minutesFromDuration("20")).toBe(20);
    expect(minutesFromDuration("PT0M")).toBeNull();
    expect(minutesFromDuration("בערך שעה")).toBeNull();
    expect(minutesFromDuration(undefined)).toBeNull();
  });

  it("reads a serving count only when the page gives one", () => {
    expect(servingsFromYield("4 מנות")).toBe(4);
    expect(servingsFromYield(["6"])).toBe(6);
    expect(servingsFromYield("מנות")).toBeNull();
    expect(servingsFromYield("500 מנות")).toBeNull();
  });
});

describe("ingredientFromLine", () => {
  it("splits a leading amount and a known unit off the name", () => {
    expect(ingredientFromLine("2 כוסות קמח")).toEqual({
      quantity: 2,
      unit: "כוסות",
      name: "קמח",
      note: null,
    });
    expect(ingredientFromLine("1/2 כפית סודה לשתייה")).toEqual({
      quantity: 0.5,
      unit: "כפית",
      name: "סודה לשתייה",
      note: null,
    });
    expect(ingredientFromLine("1½ כוס סוכר")).toEqual({
      quantity: 1.5,
      unit: "כוס",
      name: "סוכר",
      note: null,
    });
    expect(ingredientFromLine("4 ביצים")).toEqual({
      quantity: 4,
      unit: null,
      name: "ביצים",
      note: null,
    });
  });

  it("keeps a parenthetical as the note", () => {
    expect(ingredientFromLine("1 כף פפריקה (מתוקה)")).toEqual({
      quantity: 1,
      unit: "כף",
      name: "פפריקה",
      note: "מתוקה",
    });
  });

  it("leaves a line it cannot split as the name, which is never wrong", () => {
    expect(ingredientFromLine("מלח לפי הטעם")).toEqual({
      quantity: null,
      unit: null,
      name: "מלח לפי הטעם",
      note: null,
    });
  });

  it("drops a line with no ingredient left in it", () => {
    expect(ingredientFromLine("2 כוסות")).toBeNull();
    expect(ingredientFromLine("   ")).toBeNull();
  });
});

describe("recipeFromPage", () => {
  it("reads the page's own recipe without a model", () => {
    const recipe = recipeFromPage(pageWith(shakshuka));
    expect(recipe).not.toBeNull();
    expect(recipe?.title).toBe("שקשוקה של סבתא");
    expect(recipe?.servings).toBe(4);
    expect(recipe?.prepTimeMinutes).toBe(10);
    expect(recipe?.cookTimeMinutes).toBe(25);
    expect(recipe?.steps).toHaveLength(3);
    expect(recipe?.ingredients[0]).toEqual({
      quantity: 4,
      unit: null,
      name: "ביצים",
      note: null,
    });
  });

  it("reads instructions given as plain strings and as sections", () => {
    const strings = recipeFromPage(
      pageWith({ ...shakshuka, recipeInstructions: ["לחתוך.", "לבשל."] }),
    );
    expect(strings?.steps).toEqual(["לחתוך.", "לבשל."]);

    const sections = recipeFromPage(
      pageWith({
        ...shakshuka,
        recipeInstructions: [
          {
            "@type": "HowToSection",
            name: "הבלילה",
            itemListElement: [{ "@type": "HowToStep", text: "לערבב." }],
          },
          { "@type": "HowToStep", text: "לאפות." },
        ],
      }),
    );
    expect(sections?.steps).toEqual(["לערבב.", "לאפות."]);
  });

  it("finds the recipe inside a @graph", () => {
    const recipe = recipeFromPage(
      pageWith({ "@graph": [{ "@type": "WebPage" }, shakshuka] }),
    );
    expect(recipe?.title).toBe("שקשוקה של סבתא");
  });

  it("gives up when the page has no recipe, no steps, or no ingredients", () => {
    expect(recipeFromPage("<html><body>אין כאן כלום</body></html>")).toBeNull();
    expect(recipeFromPage(pageWith({ ...shakshuka, recipeInstructions: [] }))).toBeNull();
    expect(recipeFromPage(pageWith({ ...shakshuka, recipeIngredient: [] }))).toBeNull();
    expect(recipeFromPage(pageWith({ ...shakshuka, name: "" }))).toBeNull();
  });

  it("leaves a page that is not in Hebrew to the model, which translates", () => {
    expect(
      recipeFromPage(
        pageWith({
          ...shakshuka,
          name: "Grandma's shakshuka",
          recipeIngredient: ["4 eggs"],
          recipeInstructions: ["Heat the oil.", "Add the eggs."],
        }),
      ),
    ).toBeNull();
  });
});
