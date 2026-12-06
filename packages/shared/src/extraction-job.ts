import { z } from "zod";

import { imageRefSchema } from "./image-ref";
import { extractableSourceTypeSchema, recipeDraftSchema } from "./recipe";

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
    imageRefs: z.array(imageRefSchema).min(1),
    /** Present only when status is `done`. */
    result: recipeDraftSchema.nullable(),
    /** Present only when status is `failed`. */
    error: z.string().min(1).nullable(),
    createdAt: z.iso.datetime(),
    updatedAt: z.iso.datetime(),
  })
  .superRefine((job, ctx) => {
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

export type ExtractionStatus = z.infer<typeof extractionStatusSchema>;
export type ExtractionJob = z.infer<typeof extractionJobSchema>;
