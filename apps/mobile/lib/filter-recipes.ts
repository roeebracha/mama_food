import type { Recipe } from "@mama/shared";

export type RecipeLayout = "list" | "grid";

function normalize(value: string): string {
  return value.trim().toLocaleLowerCase();
}

function matchesQuery(recipe: Recipe, query: string): boolean {
  if (!query) {
    return true;
  }
  const haystack = [
    recipe.title,
    recipe.notes ?? "",
    ...recipe.tags,
    ...recipe.ingredients.map((ingredient) => ingredient.name),
  ];
  return haystack.some((part) => normalize(part).includes(query));
}

export function filterRecipes(
  recipes: readonly Recipe[],
  query: string,
  categoryId: string | null,
): Recipe[] {
  const normalizedQuery = normalize(query);
  return recipes
    .filter((recipe) => (categoryId ? recipe.categoryIds.includes(categoryId) : true))
    .filter((recipe) => matchesQuery(recipe, normalizedQuery))
    .slice()
    .sort((left, right) => (left.updatedAt < right.updatedAt ? 1 : -1));
}
