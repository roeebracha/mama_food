/** Shown for a gateway, model, schema, or missing-model failure. The raw error is logged, not stored. */
export const EXTRACTION_FAILED_MESSAGE = "לא הצלחנו לפענח את התמונה. נסו שוב.";

export const IMAGE_NOT_FOUND_MESSAGE = "התמונה לא נמצאה באחסון.";

/** A download that failed for a reason other than a missing object. */
export const IMAGE_READ_FAILED_MESSAGE = "לא הצלחנו לקרוא את התמונה. נסו שוב.";

export const STUCK_JOB_MESSAGE = "הפענוח ארך יותר מדי זמן. נסו שוב.";

export const RATE_LIMIT_MESSAGE = "יותר מדי פענוחים בזמן קצר. נסו שוב מאוחר יותר.";

/** A link the server would not fetch at all: not a web address, or not a public one. */
export const PAGE_BLOCKED_MESSAGE = "אפשר לייבא רק מכתובת אינטרנט ציבורית.";

/** The page answered, but not with something we can read. */
export const PAGE_NOT_FOUND_MESSAGE = "הדף לא נמצא. בדקו את הקישור.";

export const PAGE_REFUSED_MESSAGE = "האתר הזה לא מאפשר לנו לקרוא את הדף.";

export const PAGE_READ_FAILED_MESSAGE = "לא הצלחנו לפתוח את הדף. נסו שוב.";

/** The page opened and simply has no recipe in it. */
export const PAGE_NO_RECIPE_MESSAGE = "לא מצאנו מתכון בדף הזה.";

/** The gateway, model or schema failed on a page. Same cause as EXTRACTION_FAILED_MESSAGE. */
export const PAGE_EXTRACTION_FAILED_MESSAGE = "לא הצלחנו לפענח את הדף. נסו שוב.";
