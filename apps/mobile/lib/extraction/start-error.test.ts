import { describe, expect, it } from "vitest";

import { ApiError } from "../api/library";
import { ADD_PHOTO_FAILED_MESSAGE, addPhotoErrorMessage } from "./start-error";

describe("add photo errors", () => {
  it("shows the server Hebrew message on 429", () => {
    const message = "יותר מדי פענוחים בזמן קצר. נסו שוב מאוחר יותר.";
    expect(addPhotoErrorMessage(new ApiError(429, message))).toBe(message);
  });

  it("hides other failures behind one Hebrew sentence", () => {
    expect(addPhotoErrorMessage(new ApiError(500, "gateway exploded sk-secret"))).toBe(
      ADD_PHOTO_FAILED_MESSAGE,
    );
    expect(addPhotoErrorMessage(new Error("upload-failed"))).toBe(ADD_PHOTO_FAILED_MESSAGE);
  });
});
