import type { Category, ExtractionJob, ImageSourceType, Recipe } from "@mama/shared";

export type Caller = {
  userId: string;
  jwt: string;
};

/** What a new extraction job reads: one uploaded photo, or a web page. */
export type JobSource =
  | { sourceType: ImageSourceType; imageId: string; path: string }
  | { sourceType: "link"; sourceUrl: string };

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
  /** With `limit`, at most that many recipes (newest first), applied by the query itself. */
  listRecipes(caller: Caller, options?: { limit?: number }): Promise<Recipe[]>;
  getRecipe(caller: Caller, id: string): Promise<Recipe | null>;
  saveRecipe(caller: Caller, recipe: Recipe): Promise<Recipe | "unknown-category">;
  deleteRecipe(caller: Caller, id: string): Promise<boolean>;
  startJob(caller: Caller, input: JobSource): Promise<ExtractionJob>;
  countRecentJobs(caller: Caller, sinceIso: string): Promise<number>;
  getJob(caller: Caller, id: string): Promise<ExtractionJob | null>;
  saveJob(caller: Caller, job: ExtractionJob): Promise<void>;
  deleteAccount(caller: Caller): Promise<void>;
  createUpload(caller: Caller): Promise<{ path: string; token: string; signedUrl: string }>;
  signRead(caller: Caller, path: string): Promise<string | "forbidden">;
};
