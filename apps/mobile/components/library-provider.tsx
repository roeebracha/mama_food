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
import { reduceLibrary, type LibraryState } from "@/lib/library-state";

const remote = apiBaseUrl() !== null;

const initialState: LibraryState = {
  recipes: remote ? [] : mockRecipes,
  categories: remote ? [] : mockCategories,
  previews: {},
  ready: !remote,
};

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
  const [state, dispatch] = useReducer(reduceLibrary, initialState);

  useEffect(() => {
    const supabase = getSupabase();
    if (!supabase) {
      return;
    }
    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      if (!session) {
        dispatch({ type: "clear" });
        return;
      }
      if (event !== "SIGNED_IN" && event !== "INITIAL_SESSION") {
        return;
      }
      if (!remote) {
        dispatch({ type: "local-fixtures" });
        return;
      }
      const token = session.access_token;
      void loadLibrary(token)
        .then((loaded) => {
          dispatch({ type: "replace", recipes: loaded.recipes, categories: loaded.categories });
        })
        .catch(() => {
          dispatch({ type: "clear" });
        });
    });
    return () => {
      data.subscription.unsubscribe();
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
