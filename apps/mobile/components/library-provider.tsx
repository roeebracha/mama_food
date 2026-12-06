import { mockCategories, mockRecipes, type Category, type Recipe } from "@mama/shared";
import { createContext, useContext, useEffect, useMemo, useReducer, type ReactNode } from "react";

import {
  apiBaseUrl,
  createCategory,
  createRecipe,
  deleteRemoteCategory,
  loadLibrary,
  renameRemoteCategory,
} from "@/lib/api/library";
import { getSupabase } from "@/lib/auth/client";
import { createId } from "@/lib/ids";

type LibraryState = {
  recipes: Recipe[];
  categories: Category[];
  previews: Record<string, string>;
  ready: boolean;
};

type LibraryAction =
  | { type: "add-recipe"; recipe: Recipe; previews: Record<string, string> }
  | { type: "remember-preview"; path: string; uri: string }
  | { type: "add-category"; name: string }
  | { type: "rename-category"; id: string; name: string }
  | { type: "delete-category"; id: string }
  | { type: "replace"; recipes: Recipe[]; categories: Category[] }
  | { type: "ready" };

const remote = apiBaseUrl() !== null;

const initialState: LibraryState = {
  recipes: remote ? [] : mockRecipes,
  categories: remote ? [] : mockCategories,
  previews: {},
  ready: !remote,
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
    case "replace":
      return { ...state, recipes: action.recipes, categories: action.categories, ready: true };
    case "ready":
      return { ...state, ready: true };
    default:
      return state;
  }
}

type LibraryContextValue = {
  ready: boolean;
  recipes: Recipe[];
  categories: Category[];
  previewFor: (path: string) => string | undefined;
  rememberPreview: (path: string, uri: string) => void;
  addRecipe: (recipe: Recipe) => Promise<Recipe | null>;
  addCategory: (name: string) => Promise<boolean>;
  renameCategory: (id: string, name: string) => Promise<boolean>;
  deleteCategory: (id: string) => Promise<boolean>;
};

async function accessToken(): Promise<string | null> {
  const session = (await getSupabase()?.auth.getSession())?.data.session;
  return session?.access_token ?? null;
}

const LibraryContext = createContext<LibraryContextValue | null>(null);

export function LibraryProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(reducer, initialState);

  useEffect(() => {
    if (!remote) {
      return;
    }
    let cancelled = false;
    void (async () => {
      try {
        const token = await accessToken();
        if (!token) {
          return;
        }
        const loaded = await loadLibrary(token);
        if (!cancelled) {
          dispatch({ type: "replace", recipes: loaded.recipes, categories: loaded.categories });
        }
      } finally {
        if (!cancelled) {
          dispatch({ type: "ready" });
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const value = useMemo<LibraryContextValue>(
    () => ({
      ready: state.ready,
      recipes: state.recipes,
      categories: state.categories,
      previewFor: (path) => state.previews[path],
      rememberPreview: (path, uri) => dispatch({ type: "remember-preview", path, uri }),
      addRecipe: async (recipe) => {
        if (!remote) {
          dispatch({ type: "add-recipe", recipe, previews: {} });
          return recipe;
        }
        const token = await accessToken();
        if (!token) {
          return null;
        }
        const saved = await createRecipe(token, recipe);
        dispatch({ type: "add-recipe", recipe: saved, previews: {} });
        return saved;
      },
      addCategory: async (name) => {
        const trimmed = name.trim();
        if (!trimmed || state.categories.some((category) => category.name === trimmed)) {
          return false;
        }
        if (!remote) {
          dispatch({ type: "add-category", name: trimmed });
          return true;
        }
        const token = await accessToken();
        const created = token ? await createCategory(token, trimmed) : null;
        if (!created) {
          return false;
        }
        dispatch({ type: "replace", recipes: state.recipes, categories: [...state.categories, created] });
        return true;
      },
      renameCategory: async (id, name) => {
        const trimmed = name.trim();
        if (!trimmed) {
          return false;
        }
        if (!remote) {
          dispatch({ type: "rename-category", id, name: trimmed });
          return true;
        }
        const token = await accessToken();
        if (!token || !(await renameRemoteCategory(token, id, trimmed))) {
          return false;
        }
        dispatch({ type: "rename-category", id, name: trimmed });
        return true;
      },
      deleteCategory: async (id) => {
        const inUse = state.recipes.some((recipe) => recipe.categoryIds.includes(id));
        if (inUse) {
          return false;
        }
        if (!remote) {
          dispatch({ type: "delete-category", id });
          return true;
        }
        const token = await accessToken();
        if (!token || !(await deleteRemoteCategory(token, id))) {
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
