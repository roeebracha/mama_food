import { describe, expect, it } from "vitest";

import { scoreExtraction } from "./score";

describe("extraction score", () => {
  it("counts a matching title, shared ingredients, and a close step count", () => {
    const score = scoreExtraction(
      { title: "שקשוקה", ingredientNames: ["ביצים", "עגבניות"], stepCount: 3 },
      {
        title: "שקשוקה",
        ingredients: [{ name: "ביצים" }, { name: "מלח" }],
        steps: ["א", "ב"],
      },
    );
    expect(score).toEqual({ titleMatch: true, ingredientRecall: 0.5, stepsClose: true });
  });
});
