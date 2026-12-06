import { ApiError } from "../api/library";

export const ADD_PHOTO_FAILED_MESSAGE = "לא הצלחנו לפתוח את התמונה. נסו שוב.";

export const SIGNED_OUT_MESSAGE = "צריך להיכנס לפני שמעלים תמונה.";

export const IMAGE_TOO_LARGE_MESSAGE = "התמונה גדולה מדי אחרי הכיווץ. נסו תמונה אחרת.";

export function addPhotoErrorMessage(error: unknown): string {
  if (error instanceof ApiError && error.status === 429 && error.message.trim().length > 0) {
    return error.message;
  }
  if (error instanceof Error && error.message === "signed-out") {
    return SIGNED_OUT_MESSAGE;
  }
  if (error instanceof Error && error.message === "image-too-large") {
    return IMAGE_TOO_LARGE_MESSAGE;
  }
  return ADD_PHOTO_FAILED_MESSAGE;
}
