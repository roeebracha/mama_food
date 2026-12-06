import { describe, expect, it } from "vitest";

import {
  bytesFromStorageDownload,
  isMissingRecipeImage,
  isTransientStorageFailure,
  RecipeImageReadError,
} from "./image-read";
import { readRecipeImage } from "../supabase-store";

describe("recipe image download errors", () => {
  it("treats a missing object as not found", () => {
    expect(isMissingRecipeImage({ code: "NoSuchKey", status: 404, statusCode: "404" })).toBe(true);
    expect(isMissingRecipeImage({ statusCode: "not_found", status: 400, message: "Object not found" })).toBe(
      true,
    );
    expect(isMissingRecipeImage({ status: 400, message: "Object not found" })).toBe(true);
    expect(isTransientStorageFailure({ code: "NoSuchKey", status: 404 })).toBe(false);
  });

  it("treats a network or server failure as transient", () => {
    const timeout = { message: "connect ETIMEDOUT" };
    expect(isMissingRecipeImage(timeout)).toBe(false);
    expect(isTransientStorageFailure(timeout)).toBe(true);
    expect(isTransientStorageFailure({ status: 503, code: "SlowDown", message: "slow down" })).toBe(true);
    expect(isTransientStorageFailure({ status: 500, code: "InternalError" })).toBe(true);
  });

  it("does not call an access denial a missing object or a blip", () => {
    const denied = { status: 403, code: "AccessDenied", message: "Access denied" };
    expect(isMissingRecipeImage(denied)).toBe(false);
    expect(isTransientStorageFailure(denied)).toBe(false);
  });

  it("returns bytes, null, or a typed error", async () => {
    const bytes = new Uint8Array([1, 2, 3]);
    const found = await bytesFromStorageDownload({
      data: { arrayBuffer: async () => bytes.buffer },
      error: null,
    });
    expect(found).toEqual(bytes);

    const missing = await bytesFromStorageDownload({
      data: null,
      error: { status: 400, message: "Object not found" },
    });
    expect(missing).toBeNull();

    await expect(
      bytesFromStorageDownload({
        data: null,
        error: { message: "socket hang up" },
      }),
    ).rejects.toMatchObject({ name: "RecipeImageReadError", transient: true });

    await expect(
      bytesFromStorageDownload({
        data: null,
        error: { status: 403, code: "AccessDenied", message: "no" },
      }),
    ).rejects.toBeInstanceOf(RecipeImageReadError);
  });

  it("wraps a thrown download as a transient read error", async () => {
    await expect(
      readRecipeImage("jwt", "users/a/note.jpg", async () => {
        throw new Error("fetch failed");
      }),
    ).rejects.toMatchObject({ name: "RecipeImageReadError", transient: true });
  });
});
