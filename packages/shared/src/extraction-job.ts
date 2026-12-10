import { z } from "zod";

import { imageRefSchema } from "./image-ref";
import { extractableSourceTypeSchema, imageSourceTypeSchema, recipeDraftSchema } from "./recipe";
import { sourceUrlSchema } from "./source-url";

export const extractionStatusSchema = z.enum([
  "queued",
  "processing",
  "done",
  "failed",
]);

export const extractionJobSchema = z
  .object({
    id: z.string().min(1),
    status: extractionStatusSchema,
    sourceType: extractableSourceTypeSchema,
    /** One photo for an image source. Empty for a `link` job. */
    imageRefs: z.array(imageRefSchema),
    /** The page a `link` job reads. Null for an image source. */
    sourceUrl: sourceUrlSchema.nullable().default(null),
    /** Present only when status is `done`. */
    result: recipeDraftSchema.nullable(),
    /** Present only when status is `failed`. */
    error: z.string().min(1).nullable(),
    createdAt: z.iso.datetime(),
    updatedAt: z.iso.datetime(),
  })
  .superRefine((job, ctx) => {
    if (job.sourceType === "link") {
      if (job.sourceUrl === null) {
        ctx.addIssue({
          code: "custom",
          message: "A link job has a source URL",
          path: ["sourceUrl"],
        });
      }
      if (job.imageRefs.length > 0) {
        ctx.addIssue({
          code: "custom",
          message: "A link job has no image",
          path: ["imageRefs"],
        });
      }
    } else {
      if (job.sourceUrl !== null) {
        ctx.addIssue({
          code: "custom",
          message: "Only a link job has a source URL",
          path: ["sourceUrl"],
        });
      }
      if (job.imageRefs.length === 0) {
        ctx.addIssue({
          code: "custom",
          message: "An image job has an image",
          path: ["imageRefs"],
        });
      }
    }

    if (job.updatedAt < job.createdAt) {
      ctx.addIssue({
        code: "custom",
        message: "updatedAt is earlier than createdAt",
        path: ["updatedAt"],
      });
    }

    if (job.status === "done") {
      if (job.result === null) {
        ctx.addIssue({
          code: "custom",
          message: "A done job includes a draft recipe",
          path: ["result"],
        });
      }
      if (job.error !== null) {
        ctx.addIssue({
          code: "custom",
          message: "A done job has no error",
          path: ["error"],
        });
      }
      return;
    }

    if (job.result !== null) {
      ctx.addIssue({
        code: "custom",
        message: "A draft is only present when the job is done",
        path: ["result"],
      });
    }

    if (job.status === "failed") {
      if (job.error === null) {
        ctx.addIssue({
          code: "custom",
          message: "A failed job includes an error",
          path: ["error"],
        });
      }
      return;
    }

    if (job.error !== null) {
      ctx.addIssue({
        code: "custom",
        message: "An error is only present when the job failed",
        path: ["error"],
      });
    }
  });

/**
 * The body that starts a job: one photo, or one page, never both (ADR-026).
 * The phone sends it and the API parses it with this same schema.
 */
export const extractionJobStartSchema = z.union([
  z.object({
    sourceType: imageSourceTypeSchema,
    imageRefs: z.array(imageRefSchema).length(1),
  }),
  z.object({
    sourceType: z.literal("link"),
    sourceUrl: sourceUrlSchema,
  }),
]);

export type ExtractionStatus = z.infer<typeof extractionStatusSchema>;
export type ExtractionJobStart = z.infer<typeof extractionJobStartSchema>;
export type ExtractionJob = z.infer<typeof extractionJobSchema>;
