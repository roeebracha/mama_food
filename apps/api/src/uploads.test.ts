import { describe, expect, it } from "vitest";

import { ownedUploadPath, pathBelongsToUser, publicStorageUrl } from "./uploads";

describe("upload paths", () => {
  it("builds a path under the caller and rejects everyone else", () => {
    const path = ownedUploadPath("user-a");
    expect(path.startsWith("users/user-a/")).toBe(true);
    expect(path.endsWith(".jpg")).toBe(true);
    expect(pathBelongsToUser("user-a", path)).toBe(true);
    expect(pathBelongsToUser("user-b", path)).toBe(false);
    expect(pathBelongsToUser("user-a", "users/user-a/../user-b/note.jpg")).toBe(false);
    expect(pathBelongsToUser("user-a", "/users/user-a/note.jpg")).toBe(false);
  });

  it("rewrites only the host of a signed url so a phone can open it", () => {
    const signed = "http://127.0.0.1:54321/storage/v1/object/upload/sign/recipe-images/users/a/n.jpg?token=abc";
    expect(publicStorageUrl(signed, "http://192.168.1.20:54321")).toBe(
      "http://192.168.1.20:54321/storage/v1/object/upload/sign/recipe-images/users/a/n.jpg?token=abc",
    );
    expect(publicStorageUrl(signed, "")).toBe(signed);
    expect(publicStorageUrl(signed, "javascript:alert(1)")).toBe(signed);
    expect(publicStorageUrl("not a url", "http://192.168.1.20:54321")).toBe("not a url");
  });
});
