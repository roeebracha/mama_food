import { describe, expect, it } from "vitest";

import { ApiError } from "../api/library";
import {
  ADD_LINK_FAILED_MESSAGE,
  ADD_PHOTO_FAILED_MESSAGE,
  LINK_NOT_PUBLIC_MESSAGE,
  addLinkErrorMessage,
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
});

describe("add link errors", () => {
  it("says the address is not public when the API refuses the link", () => {
    expect(addLinkErrorMessage(new ApiError(400, "invalid-link"))).toBe(LINK_NOT_PUBLIC_MESSAGE);
  });

  it("shows the server Hebrew message on 429", () => {
    const message = "יותר מדי פענוחים בזמן קצר. נסו שוב מאוחר יותר.";
    expect(addLinkErrorMessage(new ApiError(429, message))).toBe(message);
  });

  it("hides other failures behind one Hebrew sentence that is about the link, not a photo", () => {
    expect(addLinkErrorMessage(new ApiError(400, "invalid-job"))).toBe(ADD_LINK_FAILED_MESSAGE);
    expect(addLinkErrorMessage(new ApiError(500, "boom"))).toBe(ADD_LINK_FAILED_MESSAGE);
    expect(addLinkErrorMessage(new Error("signed-out"))).toBe(ADD_LINK_FAILED_MESSAGE);
  });
});
