import { mockCategories, mockRecipes, type Category, type Recipe } from "@mama/shared";
import { createContext, useContext, useMemo, useReducer, type ReactNode } from "react";

import { createId } from "@/lib/ids";

type LibraryState = {
  recipes: Recipe[];
  categories: Category[];
  previews: Record<string, string>;
};

type LibraryAction =
  | { type: "add-recipe"; recipe: Recipe; previews: Record<string, string> }
  | { type: "remember-preview"; path: string; uri: string }
  | { type: "add-category"; name: string }
  | { type: "rename-category"; id: string; name: string }
  | { type: "delete-category"; id: string };

const initialState: LibraryState = {
  recipes: mockRecipes,
  categories: mockCategories,
  previews: {},
};

function reducer(state: LibraryState, action: LibraryAction): LibraryState {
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
    default:
      return state;
  }
}

type LibraryContextValue = {
  recipes: Recipe[];
  categories: Category[];
  previewFor: (path: string) => string | undefined;
  rememberPreview: (path: string, uri: string) => void;
  addRecipe: (recipe: Recipe) => void;
  addCategory: (name: string) => boolean;
  renameCategory: (id: string, name: string) => void;
  deleteCategory: (id: string) => boolean;
};

const LibraryContext = createContext<LibraryContextValue | null>(null);

export function LibraryProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(reducer, initialState);
  const value = useMemo<LibraryContextValue>(
    () => ({
      recipes: state.recipes,
      categories: state.categories,
      previewFor: (path) => state.previews[path],
      rememberPreview: (path, uri) => dispatch({ type: "remember-preview", path, uri }),
      addRecipe: (recipe) => dispatch({ type: "add-recipe", recipe, previews: {} }),
      addCategory: (name) => {
        const trimmed = name.trim();
        if (!trimmed || state.categories.some((category) => category.name === trimmed)) {
          return false;
        }
        dispatch({ type: "add-category", name: trimmed });
        return true;
      },
      renameCategory: (id, name) => dispatch({ type: "rename-category", id, name }),
      deleteCategory: (id) => {
        const inUse = state.recipes.some((recipe) => recipe.categoryIds.includes(id));
        if (inUse) {
          return false;
        }
        dispatch({ type: "delete-category", id });
        return true;
      },
    }),
    [state],
  );

  return <LibraryContext.Provider value={value}>{children}</LibraryContext.Provider>;
}

export function useLibrary(): LibraryContextValue {
  const value = useContext(LibraryContext);
  if (!value) {
    throw new Error("useLibrary must be used inside LibraryProvider");
  }
  return value;
}

export function useRecipe(id: string | undefined): Recipe | undefined {
  const { recipes } = useLibrary();
  if (!id) {
    return undefined;
  }
  return recipes.find((recipe) => recipe.id === id);
}
