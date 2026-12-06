import { describe, expect, it } from "vitest";

import { ApiError } from "../api/library";
import {
  ADD_PHOTO_FAILED_MESSAGE,
  IMAGE_TOO_LARGE_MESSAGE,
  SIGNED_OUT_MESSAGE,
  addPhotoErrorMessage,
} from "./start-error";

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

  it("says when the cook is signed out or the photo is still too large", () => {
    expect(addPhotoErrorMessage(new Error("signed-out"))).toBe(SIGNED_OUT_MESSAGE);
    expect(addPhotoErrorMessage(new Error("image-too-large"))).toBe(IMAGE_TOO_LARGE_MESSAGE);
  });
});
