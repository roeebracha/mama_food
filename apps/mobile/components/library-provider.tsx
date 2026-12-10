import { mockCategories, mockRecipes, type Category, type Recipe } from "@mama/shared";
import { createContext, useCallback, useContext, useEffect, useMemo, useReducer, type Dispatch, type ReactNode } from "react";

import {
  ApiError,
  apiBaseUrl,
  createCategory,
  createRecipe,
  deleteRemoteCategory,
  loadLibrary,
  renameRemoteCategory,
} from "@/lib/api/library";
import { getSupabase } from "@/lib/auth/client";
import { runWithLiveSession } from "@/lib/auth/live-session";
import { reduceLibrary, type LibraryAction, type LibraryState } from "@/lib/library-state";

const remote = apiBaseUrl() !== null;

const initialState: LibraryState = {
  recipes: remote ? [] : mockRecipes,
  categories: remote ? [] : mockCategories,
  previews: {},
  ready: !remote,
  loadFailed: false,
};

type LibraryContextValue = {
  ready: boolean;
  /** The library could not be loaded (our side or the network). `reload` tries again. */
  loadFailed: boolean;
  reload: () => void;
  recipes: Recipe[];
  categories: Category[];
  previewFor: (path: string) => string | undefined;
  rememberPreview: (path: string, uri: string) => void;
  addRecipe: (recipe: Recipe) => Promise<Recipe | null>;
  addCategory: (name: string) => Promise<boolean>;
  renameCategory: (id: string, name: string) => Promise<boolean>;
  deleteCategory: (id: string) => Promise<boolean>;
};

const LibraryContext = createContext<LibraryContextValue | null>(null);

/**
 * Loads the library with a session that is refreshed if it expired. No session means the
 * cook signed out, so the cache is cleared; any other failure is shown as `oops` with a retry.
 */
function loadWithLiveSession(dispatch: Dispatch<LibraryAction>): void {
  void runWithLiveSession((token) => loadLibrary(token))
    .then((loaded) => {
      if (!loaded) {
        dispatch({ type: "clear" });
        return;
      }
      dispatch({ type: "replace", recipes: loaded.recipes, categories: loaded.categories });
    })
    .catch(() => {
      dispatch({ type: "load-failed" });
    });
}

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
      // Use the session from this event. Calling getSession inside the callback
      // deadlocks the auth client's lock.
      void loadLibrary(session.access_token)
        .then((loaded) => {
          dispatch({ type: "replace", recipes: loaded.recipes, categories: loaded.categories });
        })
        .catch((error: unknown) => {
          if (!(error instanceof ApiError) || error.status !== 401) {
            dispatch({ type: "load-failed" });
            return;
          }
          loadWithLiveSession(dispatch);
        });
    });
    return () => {
      data.subscription.unsubscribe();
    };
  }, []);

  const reload = useCallback(() => {
    if (!remote) {
      return;
    }
    dispatch({ type: "loading" });
    loadWithLiveSession(dispatch);
  }, []);

  const value = useMemo<LibraryContextValue>(
    () => ({
      ready: state.ready,
      loadFailed: state.loadFailed,
      reload,
      recipes: state.recipes,
      categories: state.categories,
      previewFor: (path) => state.previews[path],
      rememberPreview: (path, uri) => dispatch({ type: "remember-preview", path, uri }),
      addRecipe: async (recipe) => {
        if (!remote) {
          dispatch({ type: "add-recipe", recipe, previews: {} });
          return recipe;
        }
        const saved = await runWithLiveSession((token) => createRecipe(token, recipe));
        if (!saved) {
          return null;
        }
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
        const created = await runWithLiveSession((token) => createCategory(token, trimmed));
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
        const renamed = await runWithLiveSession((token) => renameRemoteCategory(token, id, trimmed));
        if (!renamed) {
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
        const removed = await runWithLiveSession((token) => deleteRemoteCategory(token, id));
        if (!removed) {
          return false;
        }
        dispatch({ type: "delete-category", id });
        return true;
      },
    }),
    [state, reload],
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
