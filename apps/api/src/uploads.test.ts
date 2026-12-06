import { describe, expect, it } from "vitest";

import { ownedUploadPath, pathBelongsToUser } from "./uploads";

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
});
