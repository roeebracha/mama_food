import { z } from "zod";

/**
 * The web page a recipe was imported from. Only http and https, no embedded
 * credentials, and short enough to store and log. Whether the server may fetch
 * it is a separate check in apps/api.
 */
export const SOURCE_URL_MAX_LENGTH = 2048;

function parsedWebUrl(value: string): URL | null {
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:" ? url : null;
  } catch {
    return null;
  }
}

export const sourceUrlSchema = z
  .string()
  .trim()
  .min(1)
  .max(SOURCE_URL_MAX_LENGTH)
  .refine((value) => parsedWebUrl(value) !== null, {
    message: "A source URL is an http or https address",
  })
  .refine(
    (value) => {
      const url = parsedWebUrl(value);
      return url === null || (url.username === "" && url.password === "");
    },
    { message: "A source URL does not carry a user name or password" },
  );

export type SourceUrl = z.infer<typeof sourceUrlSchema>;
