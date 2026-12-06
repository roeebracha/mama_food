import { categorySchema, recipeSchema, type Category, type Recipe } from "@mama/shared";
import { z } from "zod";

export class ApiError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export function apiBaseUrl(): string | null {
  const value = process.env.EXPO_PUBLIC_API_URL;
  return value ? value.replace(/\/$/, "") : null;
}

export async function apiJson<T>(
  path: string,
  token: string,
  init?: { method?: string; body?: unknown },
  fetchImpl: typeof fetch = fetch,
): Promise<T> {
  const base = apiBaseUrl();
  if (!base) {
    throw new ApiError(0, "missing-api-url");
  }
  const response = await fetchImpl(`${base}${path}`, {
    method: init?.method ?? "GET",
    headers: {
      authorization: `Bearer ${token}`,
      ...(init?.body === undefined ? {} : { "content-type": "application/json" }),
    },
    body: init?.body === undefined ? undefined : JSON.stringify(init.body),
  });
  const payload = (await response.json().catch(() => ({}))) as { error?: string };
  if (!response.ok) {
    throw new ApiError(response.status, payload.error ?? "request-failed");
  }
  return payload as T;
}

const recipeList = z.object({ recipes: z.array(recipeSchema) });
const categoryList = z.object({ categories: z.array(categorySchema) });

export async function loadLibrary(token: string, fetchImpl?: typeof fetch) {
  await apiJson("/v1/bootstrap", token, { method: "POST" }, fetchImpl);
  const [recipes, categories] = await Promise.all([
    apiJson<unknown>("/v1/recipes", token, undefined, fetchImpl),
    apiJson<unknown>("/v1/categories", token, undefined, fetchImpl),
  ]);
  return {
    recipes: recipeList.parse(recipes).recipes,
    categories: categoryList.parse(categories).categories,
  };
}

export async function createRecipe(token: string, recipe: Recipe, fetchImpl?: typeof fetch): Promise<Recipe> {
  const body = await apiJson<{ recipe: unknown }>("/v1/recipes", token, { method: "POST", body: recipe }, fetchImpl);
  return recipeSchema.parse(body.recipe);
}

export async function createCategory(
  token: string,
  name: string,
  fetchImpl?: typeof fetch,
): Promise<Category | null> {
  try {
    const body = await apiJson<{ category: unknown }>(
      "/v1/categories",
      token,
      { method: "POST", body: { name } },
      fetchImpl,
    );
    return categorySchema.parse(body.category);
  } catch (error) {
    if (error instanceof ApiError && (error.status === 409 || error.status === 400)) {
      return null;
    }
    throw error;
  }
}

export async function renameRemoteCategory(
  token: string,
  id: string,
  name: string,
  fetchImpl?: typeof fetch,
): Promise<boolean> {
  try {
    await apiJson(`/v1/categories/${id}`, token, { method: "PATCH", body: { name } }, fetchImpl);
    return true;
  } catch (error) {
    if (error instanceof ApiError && (error.status === 404 || error.status === 409 || error.status === 400)) {
      return false;
    }
    throw error;
  }
}

export async function deleteRemoteCategory(
  token: string,
  id: string,
  fetchImpl?: typeof fetch,
): Promise<boolean> {
  try {
    await apiJson(`/v1/categories/${id}`, token, { method: "DELETE" }, fetchImpl);
    return true;
  } catch (error) {
    if (error instanceof ApiError && (error.status === 404 || error.status === 409)) {
      return false;
    }
    throw error;
  }
}
