import { ApiError } from "../api/library";

export const ADD_PHOTO_FAILED_MESSAGE = "לא הצלחנו לפתוח את התמונה. נסו שוב.";

export const ADD_LINK_FAILED_MESSAGE = "לא הצלחנו לשלוח את הקישור. נסו שוב.";

/** The API's `invalid-link`: the address is not one the server may fetch. Same words as the worker's. */
export const LINK_NOT_PUBLIC_MESSAGE = "אפשר לייבא רק מכתובת אינטרנט ציבורית.";

// The 429 body is a Hebrew sentence written for the cook (ADR-020).
function rateLimitMessage(error: unknown): string | null {
  if (error instanceof ApiError && error.status === 429 && error.message.trim().length > 0) {
    return error.message;
  }
  return null;
}

export function addPhotoErrorMessage(error: unknown): string {
  return rateLimitMessage(error) ?? ADD_PHOTO_FAILED_MESSAGE;
}

export function addLinkErrorMessage(error: unknown): string {
  if (error instanceof ApiError && error.status === 400 && error.message === "invalid-link") {
    return LINK_NOT_PUBLIC_MESSAGE;
  }
  return rateLimitMessage(error) ?? ADD_LINK_FAILED_MESSAGE;
}
