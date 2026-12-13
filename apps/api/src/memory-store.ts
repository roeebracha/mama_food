import { extractionJobSchema, type Category, type ExtractionJob, type Recipe } from "@mama/shared";

import { expireStuckProcessingJob } from "./extraction/stuck";
import type { LibraryStore } from "./store";
import { ownedUploadPath, pathBelongsToUser } from "./uploads";

type Bucket = {
  categories: Category[];
  recipes: Recipe[];
  jobs: ExtractionJob[];
};

function bucket(map: Map<string, Bucket>, userId: string): Bucket {
  const existing = map.get(userId);
  if (existing) {
    return existing;
  }
  const created: Bucket = { categories: [], recipes: [], jobs: [] };
  map.set(userId, created);
  return created;
}

export function createMemoryStore(options?: { now?: () => Date }): LibraryStore {
  const users = new Map<string, Bucket>();
  const now = options?.now ?? (() => new Date());

  return {
    async listCategories(caller) {
      return [...bucket(users, caller.userId).categories].sort(
        (left, right) => left.sortOrder - right.sortOrder,
      );
    },
    async createCategory(caller, name) {
      const data = bucket(users, caller.userId);
      if (data.categories.some((category) => category.name === name)) {
        return "duplicate";
      }
      const sortOrder = data.categories.reduce((max, category) => Math.max(max, category.sortOrder), -1);
      const category: Category = { id: crypto.randomUUID(), name, sortOrder: sortOrder + 1 };
      data.categories.push(category);
      return category;
    },
    async renameCategory(caller, id, name) {
      const data = bucket(users, caller.userId);
      const current = data.categories.find((category) => category.id === id);
      if (!current) {
        return "missing";
      }
      if (data.categories.some((category) => category.id !== id && category.name === name)) {
        return "duplicate";
      }
      current.name = name;
      return "ok";
    },
    async deleteCategory(caller, id) {
      const data = bucket(users, caller.userId);
      if (!data.categories.some((category) => category.id === id)) {
        return "missing";
      }
      if (data.recipes.some((recipe) => recipe.categoryIds.includes(id))) {
        return "in-use";
      }
      data.categories = data.categories.filter((category) => category.id !== id);
      return "ok";
    },
    async bootstrap(caller, starters) {
      const data = bucket(users, caller.userId);
      if (data.categories.length > 0) {
        return [...data.categories].sort((left, right) => left.sortOrder - right.sortOrder);
      }
      data.categories = starters.map((starter) => ({
        id: crypto.randomUUID(),
        name: starter.name,
        sortOrder: starter.sortOrder,
      }));
      return [...data.categories];
    },
    async listRecipes(caller, options) {
      const recipes = [...bucket(users, caller.userId).recipes].sort((left, right) =>
        right.updatedAt.localeCompare(left.updatedAt),
      );
      return options?.limit === undefined ? recipes : recipes.slice(0, options.limit);
    },
    async getRecipe(caller, id) {
      return bucket(users, caller.userId).recipes.find((recipe) => recipe.id === id) ?? null;
    },
    async saveRecipe(caller, recipe) {
      const data = bucket(users, caller.userId);
      const known = new Set(data.categories.map((category) => category.id));
      if (recipe.categoryIds.some((id) => !known.has(id))) {
        return "unknown-category";
      }
      const index = data.recipes.findIndex((item) => item.id === recipe.id);
      if (index === -1) {
        data.recipes.push(recipe);
      } else {
        data.recipes[index] = recipe;
      }
      return recipe;
    },
    async deleteRecipe(caller, id) {
      const data = bucket(users, caller.userId);
      const before = data.recipes.length;
      data.recipes = data.recipes.filter((recipe) => recipe.id !== id);
      return data.recipes.length !== before;
    },
    async startJob(caller, input) {
      const stamp = now().toISOString();
      const job = extractionJobSchema.parse({
        id: crypto.randomUUID(),
        status: "queued",
        sourceType: input.sourceType,
        ...(input.sourceType === "link"
          ? { imageRefs: [], sourceUrl: input.sourceUrl }
          : { imageRefs: [{ id: input.imageId, path: input.path }], sourceUrl: null }),
        result: null,
        error: null,
        createdAt: stamp,
        updatedAt: stamp,
      });
      bucket(users, caller.userId).jobs.push(job);
      return job;
    },
    async countRecentJobs(caller, sinceIso) {
      return bucket(users, caller.userId).jobs.filter((job) => job.createdAt >= sinceIso).length;
    },
    async getJob(caller, id) {
      const data = bucket(users, caller.userId);
      const job = data.jobs.find((item) => item.id === id) ?? null;
      if (!job) {
        return null;
      }
      const expired = expireStuckProcessingJob(job, now());
      if (!expired) {
        return job;
      }
      await this.saveJob(caller, expired);
      return data.jobs.find((item) => item.id === id) ?? expired;
    },
    async saveJob(caller, job) {
      const data = bucket(users, caller.userId);
      const index = data.jobs.findIndex((item) => item.id === job.id);
      if (index === -1) {
        return;
      }
      const current = data.jobs[index];
      if (!current || current.status === "done" || current.status === "failed") {
        return;
      }
      data.jobs[index] = job;
    },
    async deleteAccount(caller) {
      users.delete(caller.userId);
    },
    async createUpload(caller) {
      const path = ownedUploadPath(caller.userId);
      return { path, token: "memory-token", signedUrl: `https://upload.example.test/${path}` };
    },
    async signRead(caller, path) {
      if (!pathBelongsToUser(caller.userId, path)) {
        return "forbidden";
      }
      return `https://read.example.test/${path}`;
    },
  };
}
