import { mockCategories, mockRecipes, type Category, type Recipe } from "@mama/shared";

import { createId } from "./ids";

export type LibraryState = {
  recipes: Recipe[];
  categories: Category[];
  previews: Record<string, string>;
  ready: boolean;
};

export type LibraryAction =
  | { type: "add-recipe"; recipe: Recipe; previews: Record<string, string> }
  | { type: "remember-preview"; path: string; uri: string }
  | { type: "add-category"; name: string }
  | { type: "rename-category"; id: string; name: string }
  | { type: "delete-category"; id: string }
  | { type: "replace"; recipes: Recipe[]; categories: Category[] }
  | { type: "ready" }
  | { type: "clear" }
  | { type: "local-fixtures" };

export function reduceLibrary(state: LibraryState, action: LibraryAction): LibraryState {
  switch (action.type) {
    case "remember-preview":
      return { ...state, previews: { ...state.previews, [action.path]: action.uri } };
    case "add-recipe":
      return {
        ...state,
        recipes: [action.recipe, ...state.recipes.filter((recipe) => recipe.id !== action.recipe.id)],
        previews: { ...state.previews, ...action.previews },
      };
    case "add-category": {
      const name = action.name.trim();
      if (!name || state.categories.some((category) => category.name === name)) {
        return state;
      }
      const sortOrder = state.categories.reduce(
        (max, category) => Math.max(max, category.sortOrder),
        -1,
      );
      return {
        ...state,
        categories: [
          ...state.categories,
          { id: createId("cat"), name, sortOrder: sortOrder + 1 },
        ],
      };
    }
    case "rename-category": {
      const name = action.name.trim();
      if (!name) {
        return state;
      }
      return {
        ...state,
        categories: state.categories.map((category) =>
          category.id === action.id ? { ...category, name } : category,
        ),
      };
    }
    case "delete-category": {
      const inUse = state.recipes.some((recipe) => recipe.categoryIds.includes(action.id));
      if (inUse) {
        return state;
      }
      return {
        ...state,
        categories: state.categories.filter((category) => category.id !== action.id),
      };
    }
    case "replace":
      return { ...state, recipes: action.recipes, categories: action.categories, ready: true };
    case "ready":
      return { ...state, ready: true };
    case "clear":
      return { recipes: [], categories: [], previews: {}, ready: true };
    case "local-fixtures":
      return { recipes: mockRecipes, categories: mockCategories, previews: {}, ready: true };
    default:
      return state;
  }
}
