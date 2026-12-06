import { ApiError } from "../api/library";

export const ADD_PHOTO_FAILED_MESSAGE = "לא הצלחנו לפתוח את התמונה. נסו שוב.";

export function addPhotoErrorMessage(error: unknown): string {
  if (error instanceof ApiError && error.status === 429 && error.message.trim().length > 0) {
    return error.message;
  }
  return ADD_PHOTO_FAILED_MESSAGE;
}
