import { createClient, type SupabaseClient } from "@supabase/supabase-js";

import { jobFromRow, recipeFromRows } from "./rows";
import type { LibraryStore } from "./store";
import { ownedUploadPath, pathBelongsToUser } from "./uploads";

type Query = SupabaseClient;

function userClient(jwt: string): Query {
  const url = process.env.SUPABASE_URL;
  const anonKey = process.env.SUPABASE_ANON_KEY;
  if (!url || !anonKey) {
    throw new Error("missing SUPABASE_URL or SUPABASE_ANON_KEY");
  }
  return createClient(url, anonKey, {
    global: { headers: { Authorization: `Bearer ${jwt}` } },
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}

async function throwIfError(error: { message: string } | null): Promise<void> {
  if (error) {
    throw new Error(error.message);
  }
}

async function ownedRecipe(db: Query, id: string) {
  const { data, error } = await db.from("recipes").select("*").eq("id", id).maybeSingle();
  await throwIfError(error);
  if (!data) {
    return null;
  }
  const [ingredients, steps, links, images] = await Promise.all([
    db.from("ingredients").select("*").eq("recipe_id", id),
    db.from("steps").select("*").eq("recipe_id", id),
    db.from("recipe_categories").select("category_id").eq("recipe_id", id),
    db.from("recipe_images").select("id, path").eq("recipe_id", id),
  ]);
  await throwIfError(ingredients.error);
  await throwIfError(steps.error);
  await throwIfError(links.error);
  await throwIfError(images.error);
  return recipeFromRows(
    data,
    ingredients.data ?? [],
    steps.data ?? [],
    (links.data ?? []).map((link) => link.category_id as string),
    images.data ?? [],
  );
}

export async function readRecipeImage(jwt: string, path: string): Promise<Uint8Array | null> {
  const { data, error } = await userClient(jwt).storage.from("recipe-images").download(path);
  if (error || !data) {
    return null;
  }
  return new Uint8Array(await data.arrayBuffer());
}

export function createSupabaseStore(
  deleteAuthUser: (userId: string) => Promise<void>,
  clientFor: (jwt: string) => Query = userClient,
): LibraryStore {
  return {
    async listCategories(caller) {
      const { data, error } = await clientFor(caller.jwt)
        .from("categories")
        .select("id, name, sort_order")
        .order("sort_order");
      await throwIfError(error);
      return (data ?? []).map((row) => ({
        id: row.id as string,
        name: row.name as string,
        sortOrder: row.sort_order as number,
      }));
    },
    async createCategory(caller, name) {
      const db = clientFor(caller.jwt);
      const { data: existing, error: listError } = await db.from("categories").select("sort_order");
      await throwIfError(listError);
      const sortOrder =
        (existing ?? []).reduce((max, row) => Math.max(max, Number(row.sort_order)), -1) + 1;
      const { data, error } = await db
        .from("categories")
        .insert({ user_id: caller.userId, name, sort_order: sortOrder })
        .select("id, name, sort_order")
        .single();
      if (error?.code === "23505") {
        return "duplicate";
      }
      await throwIfError(error);
      if (!data) {
        throw new Error("category insert returned no row");
      }
      return {
        id: String(data.id),
        name: String(data.name),
        sortOrder: Number(data.sort_order),
      };
    },
    async renameCategory(caller, id, name) {
      const { data, error } = await clientFor(caller.jwt)
        .from("categories")
        .update({ name })
        .eq("id", id)
        .select("id");
      if (error?.code === "23505") {
        return "duplicate";
      }
      await throwIfError(error);
      return data && data.length > 0 ? "ok" : "missing";
    },
    async deleteCategory(caller, id) {
      const db = clientFor(caller.jwt);
      const { count, error } = await db
        .from("recipe_categories")
        .select("recipe_id", { count: "exact", head: true })
        .eq("category_id", id);
      await throwIfError(error);
      if ((count ?? 0) > 0) {
        return "in-use";
      }
      const { data, error: deleteError } = await db.from("categories").delete().eq("id", id).select("id");
      await throwIfError(deleteError);
      return data && data.length > 0 ? "ok" : "missing";
    },
    async bootstrap(caller, starters) {
      const existing = await this.listCategories(caller);
      if (existing.length > 0) {
        return existing;
      }
      const { error } = await clientFor(caller.jwt).from("categories").insert(
        starters.map((starter) => ({
          user_id: caller.userId,
          name: starter.name,
          sort_order: starter.sortOrder,
        })),
      );
      if (error && error.code !== "23505") {
        throw new Error(error.message);
      }
      return this.listCategories(caller);
    },
    async listRecipes(caller) {
      const db = clientFor(caller.jwt);
      const { data, error } = await db.from("recipes").select("id").order("updated_at", { ascending: false });
      await throwIfError(error);
      const recipes = [];
      for (const row of data ?? []) {
        const recipe = await ownedRecipe(db, row.id as string);
        if (recipe) {
          recipes.push(recipe);
        }
      }
      return recipes;
    },
    async getRecipe(caller, id) {
      return ownedRecipe(clientFor(caller.jwt), id);
    },
    async saveRecipe(caller, recipe) {
      const db = clientFor(caller.jwt);
      if (recipe.categoryIds.length > 0) {
        const { data, error } = await db.from("categories").select("id").in("id", recipe.categoryIds);
        await throwIfError(error);
        if ((data ?? []).length !== new Set(recipe.categoryIds).size) {
          return "unknown-category";
        }
      }
      const { error } = await db.from("recipes").upsert({
        id: recipe.id,
        user_id: caller.userId,
        title: recipe.title,
        servings: recipe.servings,
        prep_time_minutes: recipe.prepTimeMinutes,
        cook_time_minutes: recipe.cookTimeMinutes,
        source_type: recipe.sourceType,
        notes: recipe.notes,
        tags: recipe.tags,
        created_at: recipe.createdAt,
        updated_at: recipe.updatedAt,
      });
      await throwIfError(error);
      await throwIfError((await db.from("ingredients").delete().eq("recipe_id", recipe.id)).error);
      await throwIfError((await db.from("steps").delete().eq("recipe_id", recipe.id)).error);
      await throwIfError((await db.from("recipe_categories").delete().eq("recipe_id", recipe.id)).error);
      await throwIfError((await db.from("recipe_images").delete().eq("recipe_id", recipe.id)).error);
      if (recipe.ingredients.length > 0) {
        await throwIfError(
          (
            await db.from("ingredients").insert(
              recipe.ingredients.map((ingredient, index) => ({
                id: ingredient.id,
                recipe_id: recipe.id,
                position: index + 1,
                quantity: ingredient.quantity,
                unit: ingredient.unit,
                name: ingredient.name,
                note: ingredient.note,
              })),
            )
          ).error,
        );
      }
      if (recipe.steps.length > 0) {
        await throwIfError(
          (
            await db.from("steps").insert(
              recipe.steps.map((step) => ({
                id: step.id,
                recipe_id: recipe.id,
                order: step.order,
                text: step.text,
              })),
            )
          ).error,
        );
      }
      if (recipe.categoryIds.length > 0) {
        await throwIfError(
          (
            await db.from("recipe_categories").insert(
              recipe.categoryIds.map((categoryId) => ({
                recipe_id: recipe.id,
                category_id: categoryId,
              })),
            )
          ).error,
        );
      }
      if (recipe.originalImages.length > 0) {
        await throwIfError(
          (
            await db.from("recipe_images").insert(
              recipe.originalImages.map((image) => ({
                id: image.id,
                recipe_id: recipe.id,
                path: image.path,
              })),
            )
          ).error,
        );
      }
      return recipe;
    },
    async deleteRecipe(caller, id) {
      const { data, error } = await clientFor(caller.jwt).from("recipes").delete().eq("id", id).select("id");
      await throwIfError(error);
      return Boolean(data && data.length > 0);
    },
    async startJob(caller, input) {
      const { data, error } = await clientFor(caller.jwt)
        .from("extraction_jobs")
        .insert({
          user_id: caller.userId,
          status: "queued",
          source_type: input.sourceType,
          source_path: input.path,
        })
        .select("*")
        .single();
      await throwIfError(error);
      return jobFromRow(data);
    },
    async saveJob(caller, job) {
      const { error } = await clientFor(caller.jwt)
        .from("extraction_jobs")
        .update({
          status: job.status,
          result: job.result,
          error: job.error,
          updated_at: job.updatedAt,
        })
        .eq("id", job.id);
      await throwIfError(error);
    },
    async getJob(caller, id) {
      const { data, error } = await clientFor(caller.jwt)
        .from("extraction_jobs")
        .select("*")
        .eq("id", id)
        .maybeSingle();
      await throwIfError(error);
      return data ? jobFromRow(data) : null;
    },
    async deleteAccount(caller) {
      await deleteAuthUser(caller.userId);
    },
    async createUpload(caller) {
      const path = ownedUploadPath(caller.userId);
      const { data, error } = await clientFor(caller.jwt)
        .storage.from("recipe-images")
        .createSignedUploadUrl(path);
      await throwIfError(error);
      if (!data) {
        throw new Error("signed upload was empty");
      }
      return { path: data.path, token: data.token, signedUrl: data.signedUrl };
    },
    async signRead(caller, path) {
      if (!pathBelongsToUser(caller.userId, path)) {
        return "forbidden";
      }
      const { data, error } = await clientFor(caller.jwt)
        .storage.from("recipe-images")
        .createSignedUrl(path, 60 * 10);
      await throwIfError(error);
      if (!data?.signedUrl) {
        throw new Error("signed read was empty");
      }
      return data.signedUrl;
    },
  };
}

export function createServiceRoleDeleter(): (userId: string) => Promise<void> {
  const url = process.env.SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceRoleKey) {
    return async () => {
      throw new Error("missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY");
    };
  }
  const admin = createClient(url, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  return async (userId) => {
    const { error } = await admin.auth.admin.deleteUser(userId);
    if (error) {
      throw new Error(error.message);
    }
  };
}
