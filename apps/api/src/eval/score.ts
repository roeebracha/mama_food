export type ExpectedRecipe = {
  title: string;
  ingredientNames: string[];
  stepCount: number;
};

export type ExtractionScore = {
  titleMatch: boolean;
  ingredientRecall: number;
  stepsClose: boolean;
};

export function scoreExtraction(
  expected: ExpectedRecipe,
  actual: { title: string; ingredients: { name: string }[]; steps: readonly unknown[] },
): ExtractionScore {
  const expectedNames = new Set(expected.ingredientNames.map((name) => name.trim()));
  const actualNames = new Set(actual.ingredients.map((ingredient) => ingredient.name.trim()));
  let hits = 0;
  for (const name of expectedNames) {
    if (actualNames.has(name)) {
      hits += 1;
    }
  }
  return {
    titleMatch: actual.title.trim() === expected.title.trim(),
    ingredientRecall: expectedNames.size === 0 ? 1 : hits / expectedNames.size,
    stepsClose: Math.abs(actual.steps.length - expected.stepCount) <= 1,
  };
}
