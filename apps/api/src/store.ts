import type { Category, ExtractionJob, ExtractableSourceType, Recipe } from "@mama/shared";

export type Caller = {
  userId: string;
  jwt: string;
};

export type LibraryStore = {
  listCategories(caller: Caller): Promise<Category[]>;
  createCategory(caller: Caller, name: string): Promise<Category | "duplicate">;
  renameCategory(
    caller: Caller,
    id: string,
    name: string,
  ): Promise<"ok" | "missing" | "duplicate">;
  deleteCategory(caller: Caller, id: string): Promise<"ok" | "missing" | "in-use">;
  bootstrap(caller: Caller, starters: readonly { name: string; sortOrder: number }[]): Promise<Category[]>;
  listRecipes(caller: Caller): Promise<Recipe[]>;
  getRecipe(caller: Caller, id: string): Promise<Recipe | null>;
  saveRecipe(caller: Caller, recipe: Recipe): Promise<Recipe | "unknown-category">;
  deleteRecipe(caller: Caller, id: string): Promise<boolean>;
  startJob(
    caller: Caller,
    input: { sourceType: ExtractableSourceType; imageId: string; path: string },
  ): Promise<ExtractionJob>;
  countRecentJobs(caller: Caller, sinceIso: string): Promise<number>;
  getJob(caller: Caller, id: string): Promise<ExtractionJob | null>;
  saveJob(caller: Caller, job: ExtractionJob): Promise<void>;
  deleteAccount(caller: Caller): Promise<void>;
  createUpload(caller: Caller): Promise<{ path: string; token: string; signedUrl: string }>;
  signRead(caller: Caller, path: string): Promise<string | "forbidden">;
};
