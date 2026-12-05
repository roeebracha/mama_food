import { mockRecipes, type Recipe } from "@mama/shared";

export function findRecipe(id: string | undefined): Recipe | undefined {
  if (!id) {
    return undefined;
  }
  return mockRecipes.find((recipe) => recipe.id === id);
}

export function recipeIdParam(id: string | string[] | undefined): string | undefined {
  return Array.isArray(id) ? id[0] : id;
}
