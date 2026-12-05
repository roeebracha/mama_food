import { z } from "zod";

/**
 * A path inside the recipe-images bucket, relative to the bucket root.
 * Signed https URLs and local picker URIs are not stored. See ADR-004.
 */
const ABSOLUTE_HTTP = /^https?:\/\//i;
const LOCAL_PREVIEW = /^(?:file|blob|data):/i;

export const storagePathSchema = z
  .string()
  .min(1)
  .refine((value) => !ABSOLUTE_HTTP.test(value), {
    message: "Image refs store a storage path, not an http URL",
  })
  .refine((value) => !LOCAL_PREVIEW.test(value), {
    message: "A local preview URI is not a storage path",
  })
  .refine((value) => !value.startsWith("/"), {
    message: "Storage paths are relative to the bucket",
  });

export const imageRefSchema = z.object({
  id: z.string().min(1),
  path: storagePathSchema,
});

export type ImageRef = z.infer<typeof imageRefSchema>;
