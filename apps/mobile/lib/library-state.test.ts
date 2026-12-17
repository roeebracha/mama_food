import { mockCategories, mockRecipes } from "@mama/shared";
import { describe, expect, it } from "vitest";

import { reduceLibrary, type LibraryState } from "./library-state";

const empty: LibraryState = { recipes: [], categories: [], previews: {}, ready: true, loadFailed: false };

describe("library cache", () => {
  it("clears recipes, categories, and previews on sign-out", () => {
    const cached = reduceLibrary(
      reduceLibrary(empty, {
        type: "replace",
        recipes: mockRecipes,
        categories: mockCategories,
      }),
      { type: "remember-preview", path: "users/previous/note.jpg", uri: "file://note" },
    );
    const cleared = reduceLibrary(cached, { type: "clear" });
    expect(cleared.recipes).toEqual([]);
    expect(cleared.categories).toEqual([]);
    expect(cleared.previews).toEqual({});
  });

  it("marks a failed load, and a retry or a successful load clears the mark", () => {
    const failed = reduceLibrary(empty, { type: "load-failed" });
    expect(failed).toMatchObject({ ready: true, loadFailed: true });
    expect(reduceLibrary(failed, { type: "loading" })).toMatchObject({ ready: false, loadFailed: false });
    expect(
      reduceLibrary(failed, { type: "replace", recipes: mockRecipes, categories: mockCategories }).loadFailed,
    ).toBe(false);
    expect(reduceLibrary(failed, { type: "clear" }).loadFailed).toBe(false);
  });
});
