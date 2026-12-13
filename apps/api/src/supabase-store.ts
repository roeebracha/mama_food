import { createClient, type SupabaseClient } from "@supabase/supabase-js";

import { bytesFromStorageDownload, RecipeImageReadError, type StorageReadFailure } from "./extraction/image-read";
import { expireStuckProcessingJob } from "./extraction/stuck";
import { jobFromRow, recipeFromEmbedded, type EmbeddedRecipeRow } from "./rows";
import type { LibraryStore } from "./store";
import { ownedUploadPath, pathBelongsToUser } from "./uploads";

const RECIPE_EMBED =
  "*, ingredients(*), steps(*), recipe_categories(category_id), recipe_images(id, path)";

const UNKNOWN_CATEGORY = "UCATG";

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

function serviceRoleClient(): Query {
  const url = process.env.SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceRoleKey) {
    throw new Error("missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY");
  }
  return createClient(url, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}

async function throwIfError(error: { message: string } | null): Promise<void> {
  if (error) {
    throw new Error(error.message);
  }
}

async function readRecipe(db: Query, id: string) {
  const { data, error } = await db
    .from("recipes")
    .select(RECIPE_EMBED)
    .eq("id", id)
    .maybeSingle();
  await throwIfError(error);
  if (!data) {
    return null;
  }
  return recipeFromEmbedded(data as EmbeddedRecipeRow);
}

async function defaultImageDownload(
  jwt: string,
  path: string,
): Promise<{ data: Blob | null; error: StorageReadFailure | null }> {
  const { data, error } = await userClient(jwt).storage.from("recipe-images").download(path);
  return { data, error };
}

export async function readRecipeImage(
  jwt: string,
  path: string,
  download: (
    jwt: string,
    path: string,
  ) => Promise<{ data: { arrayBuffer: () => Promise<ArrayBuffer> } | null; error: StorageReadFailure | null }> = defaultImageDownload,
): Promise<Uint8Array | null> {
  try {
    return await bytesFromStorageDownload(await download(jwt, path));
  } catch (error) {
    if (error instanceof RecipeImageReadError) {
      throw error;
    }
    throw new RecipeImageReadError(error, true);
  }
}

export function createSupabaseStore(
  deleteAuthUser: (userId: string) => Promise<void>,
  clientFor: (jwt: string) => Query = userClient,
  serviceFor: () => Query = serviceRoleClient,
  now: () => Date = () => new Date(),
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
      if (deleteError?.code === "23503") {
        return "in-use";
      }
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
    async listRecipes(caller, options) {
      let query = clientFor(caller.jwt)
        .from("recipes")
        .select(RECIPE_EMBED)
        .order("updated_at", { ascending: false });
      if (options?.limit !== undefined) {
        query = query.limit(options.limit);
      }
      const { data, error } = await query;
      await throwIfError(error);
      return (data ?? []).map((row) => recipeFromEmbedded(row as EmbeddedRecipeRow));
    },
    async getRecipe(caller, id) {
      return readRecipe(clientFor(caller.jwt), id);
    },
    async saveRecipe(caller, recipe) {
      const db = clientFor(caller.jwt);
      const { error } = await db.rpc("save_recipe", { p_recipe: recipe });
      if (error?.code === UNKNOWN_CATEGORY) {
        return "unknown-category";
      }
      await throwIfError(error);
      const saved = await readRecipe(db, recipe.id);
      if (!saved) {
        throw new Error("save_recipe returned no row");
      }
      return saved;
    },
    async deleteRecipe(caller, id) {
      const { data, error } = await clientFor(caller.jwt).from("recipes").delete().eq("id", id).select("id");
      await throwIfError(error);
      return Boolean(data && data.length > 0);
    },
    async startJob(caller, input) {
      const { data, error } = await serviceFor()
        .from("extraction_jobs")
        .insert({
          user_id: caller.userId,
          status: "queued",
          source_type: input.sourceType,
          ...(input.sourceType === "link"
            ? { source_url: input.sourceUrl }
            : { source_path: input.path }),
        })
        .select("*")
        .single();
      await throwIfError(error);
      return jobFromRow(data);
    },
    async countRecentJobs(caller, sinceIso) {
      const { count, error } = await clientFor(caller.jwt)
        .from("extraction_jobs")
        .select("id", { count: "exact", head: true })
        .gte("created_at", sinceIso);
      await throwIfError(error);
      return count ?? 0;
    },
    async saveJob(caller, job) {
      const { error } = await serviceFor()
        .from("extraction_jobs")
        .update({
          status: job.status,
          result: job.result,
          error: job.error,
          updated_at: job.updatedAt,
        })
        .eq("id", job.id)
        .eq("user_id", caller.userId)
        .in("status", ["queued", "processing"]);
      await throwIfError(error);
    },
    async getJob(caller, id) {
      const load = async () => {
        const { data, error } = await clientFor(caller.jwt)
          .from("extraction_jobs")
          .select("*")
          .eq("id", id)
          .maybeSingle();
        await throwIfError(error);
        return data ? jobFromRow(data) : null;
      };
      const job = await load();
      if (!job) {
        return null;
      }
      const expired = expireStuckProcessingJob(job, now());
      if (!expired) {
        return job;
      }
      await this.saveJob(caller, expired);
      return (await load()) ?? expired;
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
  return async (userId) => {
    const { error } = await serviceRoleClient().auth.admin.deleteUser(userId);
    if (error) {
      throw new Error(error.message);
    }
  };
}
